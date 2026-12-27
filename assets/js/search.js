// Both search surfaces use one request, including when the palette opens over Explore.
const searchUI = (() => {
  const normalize = text => text.normalize('NFKC').toLowerCase();
  const indexURL = document.getElementById('discovery')?.dataset.index || document.getElementById('search').dataset.links;
  let index;
  function load() {
    index ??= fetch(indexURL).then(response => {
      if (!response.ok) throw new Error(`Link index: HTTP ${response.status}`);
      return response.json();
    }).catch(error => {
      index = undefined;
      throw error;
    });
    return index;
  }

  function matches(link, term) {
    link.matches ??= normalize([link.title, link.titleEn, link.description, link.descriptionEn, link.domain].join('\n'));
    return link.matches.includes(term);
  }

  function bind(input, results, onChange) {
    let active;
    const clear = input.parentElement.querySelector('.clear-search');
    function resetSelection() {
      active?.removeAttribute('aria-current');
      active?.closest('.result')?.classList.remove('selected');
      active = null;
    }
    function change(event) {
      resetSelection();
      if (!event?.isComposing) onChange(input.value.trim());
    }
    clear.onclick = () => {
      input.value = '';
      input.focus();
      change();
    };
    input.addEventListener('compositionend', () => change());
    input.addEventListener('input', change);
    input.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape' && input.value && !input.closest('dialog')) {
        event.preventDefault();
        clear.click();
        return;
      }
      if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(event.key) || results.ariaBusy === 'true') return;
      const items = [...results.querySelectorAll('a.result, .result > a')];
      if (!items.length) return;
      event.preventDefault();
      if (event.key === 'Enter') {
        (items.includes(active) ? active : items[0]).click();
        return;
      }
      const current = items.indexOf(active);
      const next = event.key === 'ArrowDown' ? (current + 1) % items.length : (current <= 0 ? items.length - 1 : current - 1);
      resetSelection();
      active = items[next];
      active.setAttribute('aria-current', 'true');
      const row = active.closest('.result');
      row.classList.add('selected');
      row.scrollIntoView({ block: 'nearest' });
    });
    input.addEventListener('blur', resetSelection);
    results.addEventListener('pointermove', resetSelection);
    results.addEventListener('click', event => {
      if (results.ariaBusy === 'true') event.preventDefault();
    }, true);
  }

  function highlight(element, text, query) {
    if (!text || !query) {
      element.textContent = text;
      return;
    }
    const term = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let start = 0;
    for (const match of text.matchAll(new RegExp(term, 'giu'))) {
      const mark = document.createElement('mark');
      mark.textContent = match[0];
      element.append(text.slice(start, match.index), mark);
      start = match.index + match[0].length;
    }
    element.append(text.slice(start));
  }

  function row(item, query) {
    const result = document.createElement('a');
    result.className = 'result';
    result.href = item.url;
    const title = document.createElement('strong');
    const tag = document.createElement('small');
    highlight(title, item.title, query);
    tag.textContent = item.label;
    result.append(title);
    if (item.label) result.append(tag);
    if (item.text) {
      const text = document.createElement('p');
      const match = item.text.toLowerCase().indexOf(query.toLowerCase());
      const snippet = match > 36 ? '…' + item.text.slice(match - 18) : item.text;
      highlight(text, snippet, query);
      result.append(text);
    }
    return result;
  }
  return { bind, load, matches, normalize, row, highlight };
})();

(() => {
  const input = document.querySelector('#site-search');
  const results = document.querySelector('#matches');
  const status = document.querySelector('#search-status');
  const dialog = document.querySelector('#palette');
  const scopes = document.querySelectorAll('[data-scope]');
  const labels = document.querySelector('#search').dataset;
  const en = document.documentElement.lang.startsWith('en');
  let scope = 'all', version = 0, timer, pending;

  const pagefind = () => import(labels.pagefind);
  const trigger = document.querySelector('#open-search');
  let ready, warmup;
  function prepare() {
    clearTimeout(warmup);
    if (scope !== 'links') {
      ready ??= pagefind().then(api => api.init()).catch(error => {
        ready = undefined;
        console.error(error);
      });
    }
    if (labels.links && (scope === 'all' || scope === 'links')) searchUI.load().catch(console.error);
  }
  function open() {
    prepare();
    if (dialog && !dialog.open) dialog.showModal();
    input.focus();
  }
  trigger.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') warmup = setTimeout(prepare, 90);
  });
  trigger.addEventListener('pointerleave', () => clearTimeout(warmup));
  trigger.addEventListener('pointerdown', prepare);
  trigger.addEventListener('focus', prepare);
  trigger.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    open();
  };
  if (dialog) {
    dialog.querySelector('.close-search').onclick = () => dialog.close();
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        dialog.close();
      }
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  } else {
    open();
  }
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented || !document.querySelector('#shortcut-overlay').hidden) return;
    const slash = event.key === '/' && !event.target.closest('input, textarea, [contenteditable]');
    if (slash || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      const local = document.querySelector('#link-search');
      if (slash && local && !dialog?.open) local.focus();
      else open();
    }
  });

  async function links(query) {
    const { links } = await searchUI.load();
    const term = searchUI.normalize(query);
    return links.filter(link => searchUI.matches(link, term));
  }

  async function pages(query, type) {
    const api = await pagefind();
    const options = type === 'all' ? {} : { filters: { section: type } };
    return (await api.search(query, options)).results;
  }

  async function resolve(item) {
    if (!item.data) {
      return { url: item.url, label: item.domain, title: en && item.titleEn || item.title,
        text: en && item.descriptionEn || item.description };
    }
    const page = await item.data();
    const section = page.sub_results[0];
    return {
      url: section?.url || page.url,
      title: page.meta.title,
      text: section?.plain_excerpt || page.plain_excerpt,
      label: page.meta.date
    };
  }

  function updateStatus(message, count = false) {
    status.classList.toggle('count', count);
    status.textContent = message;
  }

  function queue(query, delay = 0) {
    clearTimeout(timer);
    clearTimeout(pending);
    const request = ++version;
    results.ariaBusy = String(Boolean(query));
    if (!results.childElementCount) updateStatus('');
    if (!query) {
      results.replaceChildren();
      updateStatus('');
      return;
    }
    // Keep the previous rows in place during quick edits. Only signal longer waits.
    pending = setTimeout(() => updateStatus(labels.loading), 250);
    function fail(error) {
      if (request !== version) return;
      clearTimeout(pending);
      results.ariaBusy = 'false';
      results.replaceChildren();
      updateStatus(labels.error);
      console.error(error);
    }
    async function run() {
      // The first five posts are always shown. Fetch their fragments while the link index loads.
      const hits = scope === 'links' ? Promise.resolve([]) : pages(query, scope);
      const [posts, initial, external] = await Promise.all([
        hits,
        hits.then(items => request === version ? Promise.all(items.slice(0, 5).map(resolve)) : []),
        labels.links && ['all', 'links'].includes(scope) ? links(query) : []
      ]);
      if (request !== version) return;
      const items = [...posts.slice(0, 5), ...external.slice(0, 5), ...posts.slice(5), ...external.slice(5)];
      let offset = 0;
      const more = document.createElement('button');
      more.textContent = labels.more;
      async function batch() {
        more.disabled = true;
        const rows = await Promise.all(items.slice(offset, offset + 10).map((item, i) =>
          initial[offset + i] ?? resolve(item)));
        if (request !== version) return;
        clearTimeout(pending);
        if (!offset) {
          results.replaceChildren();
          results.scrollTop = 0;
          updateStatus(items.length || labels.empty, items.length > 0);
        }
        more.remove();
        results.append(...rows.map(item => searchUI.row(item, query)));
        offset += rows.length;
        if (offset < items.length) {
          more.disabled = false;
          results.append(more);
        }
        results.ariaBusy = 'false';
      }
      more.onclick = () => batch().catch(fail);
      await batch();
    }
    timer = setTimeout(() => run().catch(fail), delay);
  }
  searchUI.bind(input, results, query => queue(query, 16));
  scopes.forEach(button => button.onclick = () => {
    input.focus();
    if (scope === button.dataset.scope) return;
    scope = button.dataset.scope;
    scopes.forEach(item => item.setAttribute('aria-pressed', item === button));
    queue(input.value.trim());
  });
})();
