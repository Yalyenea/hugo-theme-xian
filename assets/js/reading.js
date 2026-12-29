import { previewPosition } from './preview-position.js';
import { restore } from './rag/paragraph.js';

export function initReading(math) {
  const content = document.getElementById('post-content');
  const pane = document.getElementById('reading-pane');
  if (!content || !pane) return;

  if (document.documentElement.classList.contains('reading-preview')) {
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.frameElement.closest('[popover]').hidePopover();
    });
    for (const link of content.querySelectorAll('a[href]:not([href^="#"])')) link.target = '_top';
    return;
  }

  previews(content, pane, math);
  initImages(content);
  initPrint(content, math);
  initTypography(content);

  const resume = document.getElementById('resume-reading');
  if (!resume) return;
  const key = 'xian-reading:' + location.pathname;
  const language = document.querySelector('.lang-switch-btn');
  const transfer = 'xian-reading-translation';
  const sections = [content, ...content.querySelectorAll(':is(h2,h3,h4,h5,h6)[id]')];
  const offset = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mast-height')) + 16;

  // Save the fraction of a section: translated prose and formulas have different heights.
  function range(index) {
    const top = sections[index].getBoundingClientRect().top;
    const end = sections[index + 1]?.getBoundingClientRect().top ?? content.getBoundingClientRect().bottom;
    return { top, length: Math.max(1, end - top) };
  }
  function position() {
    const line = offset();
    const index = Math.max(0, sections.findLastIndex(element => element.getBoundingClientRect().top <= line + 1));
    const { top, length } = range(index);
    return { id: sections[index].id, index, fraction: Math.min(1, Math.max(0, (line - top) / length)) };
  }
  function jump(pos, translated) {
    const match = sections.findIndex(s => s.id === pos.id);
    const index = match >= 0 ? match : Math.min(pos.index, sections.length - 1);
    const heading = sections[index];
    if (translated && index) history.replaceState(history.state, '', '#' + heading.id);
    const align = () => {
      const { top, length } = range(index);
      const delta = top + pos.fraction * length - offset();
      if (Math.abs(delta) > 1) scrollBy({ top: delta, behavior: 'instant' });
    };
    heading.scrollIntoView({ behavior: 'instant' });
    // Allow the viewport renderer to replace lazy KaTeX placeholders first.
    requestAnimationFrame(() => requestAnimationFrame(align));
    resume.hidden = true;
  }
  language?.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const pos = scrollY > 0 ? position() : null;
    sessionStorage.setItem(transfer, JSON.stringify({ path: language.pathname, pos, time: Date.now() }));
  });
  const stored = JSON.parse(localStorage.getItem(key));
  const pending = JSON.parse(sessionStorage.getItem(transfer));
  if (pending) sessionStorage.removeItem(transfer);
  if (!location.hash && pending?.path === location.pathname && Date.now() - pending.time < 15000) {
    if (pending.pos) jump(pending.pos, true);
  } else if (!location.hash && stored) {
    resume.textContent += ' · ' + stored.percent + '%';
    resume.hidden = false;
    resume.onclick = () => jump(stored, false);
  }

  let timer;
  function save() {
    clearTimeout(timer);
    timer = null;
    const distance = document.documentElement.scrollHeight - innerHeight;
    if (scrollY < 100 || distance - scrollY < 48) {
      localStorage.removeItem(key);
      return;
    }
    const percent = Math.round(100 * scrollY / distance);
    localStorage.setItem(key, JSON.stringify({ ...position(), percent }));
  }
  window.addEventListener('scroll', () => {
    if (scrollY > innerHeight / 2) resume.hidden = true;
    clearTimeout(timer);
    timer = setTimeout(save, 300);
  }, { passive: true });
  window.addEventListener('pagehide', () => { if (timer) save(); });
}

function initImages(content) {
  const zoom = document.getElementById('image-zoom');
  if (!zoom) return;
  const large = new Image();
  zoom.querySelector('button').append(large);
  zoom.onclick = () => zoom.close();
  zoom.onclose = () => large.removeAttribute('src');

  for (const image of content.querySelectorAll('img')) {
    if (image.closest('a, button')) continue;
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.setAttribute('aria-label', [zoom.ariaLabel, image.alt].filter(Boolean).join(' · '));
    image.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      image.click();
    });
    image.addEventListener('click', () => {
      large.alt = image.alt;
      large.src = image.dataset.originalSrc || image.src;
      zoom.showModal();
    });
  }
}

function initTypography(content) {
  const settings = document.getElementById('reading-settings');
  if (!settings) return;

  const article = document.getElementById('article');
  const toggle = document.getElementById('reading-toggle');
  const inputs = settings.querySelectorAll('input');
  const leading = settings.querySelector('#reading-leading');
  const width = settings.querySelector('#reading-width');
  const maxWidth = Number(width.max);
  leading.defaultValue = getComputedStyle(content).getPropertyValue('--leading').trim();

  function apply(input) {
    const value = input.valueAsNumber;
    const label = input === leading ? value.toFixed(2) : value + '%';
    input.nextElementSibling.value = label;
    input.setAttribute('aria-valuetext', label);
    article.style.setProperty('--' + input.id, input === leading ? value : value / 100);
  }

  function sync() {
    for (const input of inputs) {
      input.value = localStorage.getItem('xian-' + input.id) ?? input.defaultValue;
      apply(input);
    }
  }
  settings.addEventListener('input', event => apply(event.target));
  settings.addEventListener('change', ({ target }) => {
    localStorage.setItem('xian-' + target.id, target.value);
  });
  document.getElementById('reading-reset').onclick = () => {
    for (const input of inputs) localStorage.removeItem('xian-' + input.id);
    sync();
  };

  toggle.onclick = () => {
    settings.hidden = !settings.hidden;
    toggle.setAttribute('aria-expanded', !settings.hidden);
  };
  settings.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    toggle.click();
    toggle.focus();
  });

  // Keep the range under the pointer even if a new column width rewraps the title.
  width.addEventListener('pointerdown', () => {
    settings.parentElement.style.setProperty('--drag-columns', getComputedStyle(article).gridTemplateColumns);
  });

  const base = parseFloat(getComputedStyle(article).getPropertyValue('--reading'));
  new ResizeObserver(([entry]) => {
    const limit = Math.floor(100 * entry.contentRect.width / base);
    const max = Math.min(maxWidth, Math.max(100, limit));
    if (+width.max !== max) {
      width.max = max;
      sync();
    }
  }).observe(article);

  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  window.addEventListener('storage', event => {
    if (!event.key || event.key.startsWith('xian-reading-')) sync();
  });
  sync();
  toggle.hidden = false;
}

function initPrint(content, math) {
  const button = document.getElementById('export-pdf');
  if (!button) return;

  window.addEventListener('beforeprint', () => {
    const closed = content.querySelectorAll('details:not([open])');
    for (const detail of closed) detail.open = true;
    window.addEventListener('afterprint', () => {
      for (const detail of closed) detail.open = false;
    }, { once: true });
  });

  button.hidden = false;
  button.onclick = async () => {
    button.disabled = true;
    try {
      // beforeprint cannot wait for offscreen images and KaTeX fonts.
      await Promise.allSettled(Array.from(content.querySelectorAll('img'), image => {
        image.loading = 'eager';
        return image.decode();
      }));
      math?.renderAll();
      await document.fonts.ready;
      window.print();
    } finally {
      button.disabled = false;
    }
  };
}

function previews(content, pane, math) {
  const article = document.getElementById('article');
  const source = document.getElementById('read-source');
  const jump = document.getElementById('read-equation');
  const noteLink = document.getElementById('read-footnote');
  const title = document.getElementById('reading-title');
  const excerpt = document.getElementById('reading-excerpt');
  const paths = new Set([...document.querySelectorAll('.connections a')].map(a => a.pathname));
  let active, openTimer, closeTimer;

  function trigger(target) {
    if (target.closest('button')) return;
    const a = target.closest('a[href]');
    if (a) {
      if (a.origin !== location.origin || a.target || a.hasAttribute('download')) return;
      if (a.closest('.connections') || content.contains(a) &&
          (a.matches('.wikilink, .footnote-ref, [href^="#eq-"]') || paths.has(a.pathname))) return a;
    } else if (target.closest('.katex-html .base, .katex-html .tag')) {
      return target.closest('#post-content :is(.math-inline, .math-block)');
    }
  }

  const place = previewPosition(pane, content);

  function show(anchor, pointer) {
    clearTimeout(closeTimer);
    if (anchor === active) return;
    const equation = !anchor.href || anchor.matches('[href^="#eq-"]');
    const contentMath = equation && math?.equation(anchor);
    if (equation && !contentMath) return;
    const note = anchor.matches('.footnote-ref') && document.getElementById(anchor.hash.slice(1));
    active = anchor;
    source.hidden = equation || !!note;
    noteLink.hidden = !note;
    jump.hidden = !equation || !anchor.hash;
    title.replaceChildren();
    if (equation) {
      if (anchor.hash) jump.href = anchor.hash;
      title.append(contentMath.button);
      excerpt.replaceChildren(contentMath.scroll);
    } else if (note) {
      noteLink.href = anchor.hash;
      noteLink.textContent = noteLink.dataset.label + ' ' + anchor.textContent + ' ↗';
      math?.renderIn(note);
      const copy = note.cloneNode(true);
      restore(copy);
      for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
      for (const el of copy.querySelectorAll('.footnote-backref, .code-block-toolbar')) el.remove();
      const text = document.createElement('div');
      text.className = 'footnote-preview markdown-body';
      text.append(...copy.childNodes);
      excerpt.replaceChildren(text);
    } else {
      source.href = anchor.href;
      title.textContent = anchor.textContent;
      // Reuse the destination's heading, block and lazy math rendering in isolation.
      const frame = document.createElement('iframe');
      frame.id = 'reading-frame';
      frame.title = pane.getAttribute('aria-label');
      frame.onload = () => {
        if (frame.isConnected) title.textContent = frame.contentDocument.title;
      };
      frame.src = anchor.href;
      excerpt.replaceChildren(frame);
    }
    if (!pane.matches(':popover-open')) pane.showPopover();
    place(anchor, pointer);
  }

  function hide() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    if (pane.matches(':popover-open')) pane.hidePopover();
  }
  function leave() {
    clearTimeout(openTimer);
    closeTimer = setTimeout(hide, 420);
  }
  function enter(event) {
    const anchor = trigger(event.target);
    if (!anchor?.href || anchor.hash.startsWith('#eq-')) return;
    clearTimeout(closeTimer);
    clearTimeout(openTimer);
    openTimer = setTimeout(() => {
      if (anchor.isConnected && getSelection().isCollapsed) show(anchor, event.type === 'pointerover' ? event : null);
    }, 230);
  }
  article.addEventListener('pointerover', event => {
    if (event.pointerType === 'mouse' && !event.buttons && !pane.contains(event.target)) enter(event);
  });
  article.addEventListener('pointerout', event => {
    const anchor = trigger(event.target);
    if (anchor?.href && !anchor.contains(event.relatedTarget)) leave();
  });
  article.addEventListener('focusin', event => {
    if (event.target.matches('a:focus-visible') && !pane.contains(event.target)) enter(event);
  });
  article.addEventListener('focusout', event => {
    if (event.target.matches('a') && !pane.contains(event.relatedTarget)) leave();
  });
  article.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        pane.contains(event.target)) return;
    const anchor = trigger(event.target);
    if (!anchor) return;
    clearTimeout(openTimer);
    if (!anchor.href) {
      if (getSelection().isCollapsed) show(anchor, event);
    } else if (event.pointerType === 'touch' || matchMedia('(hover: none)').matches) {
      event.preventDefault();
      show(anchor, event);
    } else hide();
  });
  pane.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  pane.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !pane.classList.contains('resizing') && !pane.querySelector(':focus-visible')) leave();
  });
  pane.addEventListener('focusin', () => clearTimeout(closeTimer));
  pane.addEventListener('focusout', event => {
    if (event.relatedTarget && !pane.contains(event.relatedTarget) && !pane.matches(':hover')) leave();
  });
  pane.querySelector('.preview-bar > button').onclick = source.onclick = jump.onclick = noteLink.onclick = hide;
  pane.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') {
      clearTimeout(closeTimer);
      active = null;
      title.replaceChildren();
      excerpt.replaceChildren();
    }
  });
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
  window.addEventListener('pagehide', hide);
}
