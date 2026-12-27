(() => {
  'use strict';
  const root = document.getElementById('discovery');
  if (!root) return;
  const en = root.dataset.language === 'en';
  const label = (cn, english) => en ? english : cn;
  const $ = (id) => document.getElementById(id);
  const canvas = $('link-map');
  const ctx = canvas.getContext('2d');
  const surface = root.querySelector('.discovery-surface');
  const cloud = $('word-cloud');
  const search = $('link-search');
  const preview = $('link-preview');
  const shuffle = $('shuffle-link');
  const release = $('release-link');
  let suggestion;
  const message = $('discovery-message');
  const legend = $('topics');
  const resetMap = $('reset-map');
  const focusMap = $('focus-map');
  const number = new Intl.NumberFormat(document.documentElement.lang);
  const groupToggle = $('group-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Map();
  const state = { view: root.dataset.mode, grouped: false, term: '', highlight: '', selected: null, hover: null, scale: 1, x: 0, y: 0 };
  let data, nodes = [], visible = [], topics = [];
  const topicName = (topic) => en ? topic.nameEn : topic.name;
  const title = node => node.current.title ?? (en && node.titleEn ? node.titleEn : node.title);
  const href = node => node.current.href ?? node.url;
  const description = node => node.current.description ?? (en ? node.descriptionEn ?? node.description : node.description);
  const { normalize } = searchUI;
  function colors() {
    const dark = document.documentElement.dataset.xianTheme === 'dark';
    const palette = topics.map((topic) => {
      const hex = parseInt(topic.color.slice(1), 16);
      const channels = [hex >> 16, (hex >> 8) & 255, hex & 255];
      return `rgb(${channels.map((value) => dark ? Math.round(value * .7 + 255 * .3) : value).join(',')})`;
    });
    topics.forEach((topic, i) => {
      topic.colorCSS = palette[i];
      root.style.setProperty('--topic-' + topic.id, palette[i]);
    });
  }
  const spinButton = $('spin-map');
  let globe, frame = 0, timer, lastFrame = 0, searchTimer, canvasBox;
  let width = 0, height = 0, radius = 0, groupProgress = 0;
  let drag, transition, turning, pendingHover;
  let active = new Set();
  let spinning = !reducedMotion.matches, overGlobe = false, moved = false;
  const centerX = () => width / 2 + state.x;
  const centerY = () => height / 2 + state.y;

  function updateSpin() {
    spinButton.ariaPressed = spinning;
    spinButton.title = spinning ? label('暂停自转', 'Pause rotation') : label('开始自转', 'Start rotation');
    spinButton.setAttribute('aria-label', spinButton.title);
  }
  function toggleSpin() {
    spinning = !spinning;
    if (spinning && state.scale !== 1) fit();
    if (spinning && state.selected) clearPreview();
    updateSpin();
    scheduleDraw();
  }
  updateSpin();
  spinButton.onclick = toggleSpin;

  function scheduleDraw() {
    if (state.view !== 'map' || frame || !globe || document.hidden) return;
    clearTimeout(timer);
    frame = requestAnimationFrame(draw);
  }
  function canSpin() {
    return spinning && !overGlobe && !drag && !state.hover && !state.selected &&
      !state.highlight && !transition && !turning && !suggestion && state.scale === 1 &&
      visible.length === nodes.length;
  }
  function progress(animation, now) {
    const t = Math.max(0, Math.min(1, (now - animation.start) / animation.duration));
    return 1 - (1 - t) ** 3;
  }
  function draw(now) {
    frame = 0;
    if (!width || !height || state.view !== 'map' || !visible.length || document.hidden) return;
    if (transition) {
      const t = progress(transition, now);
      groupProgress = transition.from + (Number(state.grouped) - transition.from) * t;
      if (t === 1) transition = null;
    }
    if (turning) {
      const t = progress(turning, now);
      const delta = t - turning.last;
      globe.turn(turning.dx * delta, turning.dy * delta);
      turning.last = t;
      if (t === 1) turning = null;
    } else if (canSpin()) {
      globe.turn(Math.min(50, now - lastFrame) * .000052, 0);
    }
    lastFrame = now;
    globe.project(centerX(), centerY(), radius * state.scale, groupProgress);
    if (pendingHover && !transition && !turning) {
      const node = globe.hit(visible, pendingHover.x, pendingHover.y);
      pendingHover = null;
      if (state.hover !== node) {
        state.hover = node;
        canvas.style.cursor = node ? 'pointer' : '';
        renderPreview(node);
      }
    }
    const focused = state.hover || state.selected || suggestion;
    globe.draw(width, height, active, state.highlight, focused, focused ? relatedTo(focused) : []);
    resetMap.hidden = !moved && state.scale === 1;
    if (transition || turning) scheduleDraw();
    else if (canSpin()) timer = setTimeout(scheduleDraw, 22);
  }
  function rotateBy(dx, dy, duration) {
    turning = null;
    if (reducedMotion.matches || !duration) globe.turn(dx, dy);
    else turning = { dx, dy, duration, start: performance.now(), last: 0 };
    scheduleDraw();
  }
  function reveal(links, animate = true) {
    if (!links.length) return;
    const { dx, dy } = globe.facing(links, state.grouped);
    const distance = Math.hypot(dx, dy);
    if (state.grouped && state.scale > 1) {
      const topic = links[0].category;
      state.x = -radius * state.scale * topic.cx;
      state.y = -radius * state.scale * topic.cy;
    }
    rotateBy(dx, dy, animate && distance > .01 ? Math.min(760, 200 + 220 * distance) : 0);
  }
  function fit() {
    if (!globe) return;
    pendingHover = turning = transition = null;
    groupProgress = Number(state.grouped);
    moved = false;
    Object.assign(state, { scale: 1, x: 0, y: 0 });
    globe.reset();
    if (suggestion) reveal([suggestion], false);
    scheduleDraw();
  }
  function updateGroupToggle() {
    groupToggle.hidden = state.view !== 'map';
    groupToggle.setAttribute('aria-pressed', String(state.grouped));
    groupToggle.textContent = state.grouped ? label('合拢', 'Merge') : label('分组', 'Group');
    groupToggle.setAttribute('aria-label', state.grouped ? label('合拢为一个球', 'Merge into one globe') : label('按分类分组', 'Group by topic'));
  }
  function toggleGrouping() {
    if (!globe || !nodes.length) return;
    state.grouped = !state.grouped;
    updateGroupToggle();
    clearPreview();
    Object.assign(state, { scale: 1, x: 0, y: 0 });
    if (reducedMotion.matches) { fit(); return; }
    transition = { from: groupProgress, start: performance.now(), duration: 700 };
    if (suggestion) reveal([suggestion]);
    scheduleDraw();
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    canvasBox = box;
    if (!box.width || !box.height) return;
    if (width === box.width && height === box.height) { scheduleDraw(); return; }
    width = box.width;
    height = box.height;
    const wide = width >= 1024 && !surface.classList.contains('split') && !root.hasAttribute('data-immersive');
    const next = Math.min(wide ? width / 2 - 216 : width * .456, height * .46);
    if (radius) { state.x *= next / radius; state.y *= next / radius; }
    radius = next;
    surface.style.setProperty('--map-margin', width / 2 - radius + 'px');
    const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / width);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scheduleDraw();
  }

  function buildMap() {
    globe = new WeeklyGlobe(ctx, topics, data.links);
    nodes = globe.nodes;
    // Associations use only recorded domains and keywords, weighted toward more specific matches.
    const groups = new Map();
    nodes.forEach(node => {
      const keys = [...new Set([
        ...(node.domain ? [`domain:${normalize(node.domain)}`] : []),
        ...(node.keywords || []).filter(Boolean).map((word) => `word:${normalize(word)}`),
      ])];
      node.groups = keys.map(key => {
        if (!groups.has(key)) groups.set(key, { weight: key.startsWith('domain:') ? 2 : 1, members: [] });
        const group = groups.get(key);
        group.members.push(node);
        return group;
      });
    });
  }
  // Only the focused link needs its neighbours. Keep the same tie order as the map.
  function relatedTo(node) {
    if (node.related) return node.related;
    const scores = new Map();
    for (const group of node.groups) {
      const weight = group.weight / Math.sqrt(group.members.length);
      for (const other of group.members) {
        if (other !== node) scores.set(other, (scores.get(other) || 0) + weight);
      }
    }
    node.related = [...scores].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([other]) => other);
    return node.related;
  }
  function showMessage(text) { message.textContent = text; message.hidden = !text; }
  function buildLegend() {
    for (const topic of topics) {
      const button = document.createElement('button');
      topic.button = button;
      button.style.setProperty('--topic', 'var(--topic-' + topic.id + ')');
      const amount = document.createElement('span');
      amount.textContent = number.format(topic.count);
      amount.className = 'amount';
      const name = document.createElement('span');
      const [short, rest] = topicName(topic).split(' & ');
      name.textContent = short;
      if (rest) {
        const suffix = document.createElement('span');
        suffix.className = 'long-name';
        suffix.textContent = ' & ' + rest;
        name.append(suffix);
      }
      button.append(name, amount);
      button.title = topicName(topic) + ' · ' + amount.textContent;
      button.setAttribute('aria-label', button.title);
      function highlight(id) {
        if (id && !state.grouped && !state.selected && !reducedMotion.matches) {
          reveal(topic.links);
          moved = true;
        }
        state.highlight = id;
        scheduleDraw();
      }
      button.onpointerenter = button.onfocus = () => highlight(topic.id);
      button.onpointerleave = button.onblur = () => highlight('');
      button.onclick = () => {
        topicPicker.value = topic.id;
        filter();
        results.focus({ preventScroll: true });
      };
      legend.append(button);
    }
  }
  const results = $('results');
  const topicPicker = $('topic-picker');
  const issuePicker = $('issue-picker');
  const clearFilters = $('reset-filters');
  const topicOptions = $('topic-options');
  const issueName = n => label('第 ' + n + ' 期', 'Weekly ' + n);

  function setupFilters() {
    for (const issue of data.issues) issuePicker.add(new Option(issueName(issue.number), issue.number));
    for (const topic of topics) topicPicker.add(new Option(topicName(topic), topic.id));
    for (const option of topicPicker.options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = option.value;
      if (option.value) button.style.setProperty('--topic', 'var(--topic-' + option.value + ')');
      button.textContent = option.value ? option.text.split(' & ')[0] : label('全部', 'All');
      button.setAttribute('aria-label', option.text);
      button.onclick = () => { topicPicker.value = option.value; filter(); };
      topicOptions.append(button);
    }
    topicPicker.onchange = issuePicker.onchange = filter;
    clearFilters.onclick = () => { reset(); search.focus(); };
    root.querySelector('.discovery-filters').hidden = false;
    const params = new URLSearchParams(location.search);
    if (topics.some(t => t.id === params.get('topic'))) topicPicker.value = params.get('topic');
    if (data.issues.some(i => String(i.number) === params.get('issue'))) issuePicker.value = params.get('issue');
    const word = params.get('word');
    if (word && data.words.some(w => w.text === word)) state.term = word;
    search.value = state.term || params.get('q') || word || search.value;
    const view = params.get('view');
    setView(['cloud', 'list', 'time'].includes(view) ? view : 'map');
  }

  function syncURL() {
    const url = new URL(location.href);
    const filters = {
      view: state.view === 'map' ? '' : state.view,
      topic: topicPicker.value,
      issue: issuePicker.value,
      word: state.term,
      q: state.term ? '' : search.value.trim(),
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    const alternate = document.querySelector('.lang-switch-btn');
    if (alternate) {
      const target = new URL(alternate.href);
      target.search = url.search;
      alternate.href = target;
    }
  }

  function issueHeader(occurrence) {
    const heading = document.createElement('h2');
    heading.className = 'issue-heading';
    const link = document.createElement('a');
    link.href = new URL(occurrence.url).pathname;
    link.textContent = issueName(occurrence.issue);
    const date = document.createElement('time');
    date.dateTime = occurrence.date;
    date.textContent = occurrence.date.replaceAll('-', '.');
    heading.append(link, date);
    return heading;
  }

  function entryRow(members) {
    const node = members[0];
    const row = document.createElement('div');
    row.className = 'result';
    const query = search.value.trim();
    row.style.setProperty('--topic', 'var(--topic-' + node.topic + ')');
    function text(value) {
      const fragment = document.createDocumentFragment();
      searchUI.highlight(fragment, value, query);
      row.append(fragment);
    }
    function destination(item, name) {
      const link = document.createElement('a');
      link.href = href(item);
      link.title = item.domain;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      searchUI.highlight(link, name, query);
      link.onpointerenter = () => {
        state.hover = item;
        if (state.view === 'map' && !state.selected) reveal([item]);
        scheduleDraw();
      };
      link.onpointerleave = () => { state.hover = null; scheduleDraw(); };
      row.append(link);
    }
    const group = node.current.group;
    if (group != null) {
      // Keep related links in their sentence, even when only one matches the filter.
      for (const part of data.groups[group]) {
        if (typeof part === 'string') text(part);
        else {
          const item = members.find(member => member.id === part[0]);
          if (item) destination(item, part[1]);
          else text(part[1]);
        }
      }
    } else {
      destination(node, title(node));
      if (description(node)) text(' - ' + description(node));
    }
    return row;
  }

  function groupRows() {
    const ordered = [...visible].sort((a, b) => b.current.issue - a.current.issue || a.current.order - b.current.order);
    const entries = new Map();
    for (const node of ordered) {
      const key = node.current.group ?? node.id;
      if (!entries.has(key)) entries.set(key, []);
      entries.get(key).push(node);
    }
    return [...entries.values()];
  }

  let nextBatch, listRows;
  function renderList() {
    nextBatch?.disconnect();
    const list = state.view === 'list';
    const show = list || Boolean(search.value.trim() || topicPicker.value || issuePicker.value);
    legend.hidden = show || state.view !== 'map';
    surface.classList.toggle('split', show && !list && visible.length > 0);
    surface.classList.toggle('empty', !visible.length);
    results.hidden = !show || !visible.length;
    results.replaceChildren();
    if (results.hidden) return;
    const rows = listRows ??= groupRows();
    let offset = 0, lastIssue;
    const more = document.createElement('button');
    more.textContent = label('显示更多', 'Show more');
    function batch() {
      nextBatch.unobserve(more);
      more.remove();
      const fragment = document.createDocumentFragment();
      for (const members of rows.slice(offset, offset + 36)) {
        const current = members[0].current;
        if (current.issue !== lastIssue) {
          fragment.append(issueHeader(current));
          lastIssue = current.issue;
        }
        fragment.append(entryRow(members));
      }
      offset += 36;
      if (offset < rows.length) fragment.append(more);
      results.append(fragment);
      if (more.isConnected) nextBatch.observe(more);
    }
    nextBatch = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && more.isConnected) batch();
    }, { rootMargin: '500px 0px' });
    more.onclick = batch;
    batch();
  }

  // Switching views preserves the matches and the cloud layout keyed by their array.
  let filterKey;
  function updateMatches(query, issue, topic) {
    const key = JSON.stringify([query, issue, topic, state.term]);
    if (filterKey === key) return;
    visible = nodes.filter(node => {
      if (topic && node.topic !== topic) return false;
      if (state.term && !node.cloudKeywords.includes(state.term)) return false;
      let refs = issue ? node.occurrences.filter(o => o.issue === issue) : node.occurrences;
      if (!refs.length) return false;
      if (query && !state.term) {
        if (node.occurrences[0].issue === node.occurrences.at(-1).issue) {
          node.keywordText ??= normalize(node.keywords.join(' '));
          if (!searchUI.matches(node, query) && !node.keywordText.includes(query)) return false;
        } else {
          // For a repeated URL, show the edition whose wording matched the search.
          const match = refs.findLast(ref => {
            const english = ref.language === 'en';
            const name = ref.title ?? (english ? node.titleEn : node.title);
            const text = ref.description ?? (english ? node.descriptionEn : node.description);
            return normalize([name, text, node.domain].join('\n')).includes(query);
          });
          if (!match) return false;
          refs = refs.filter(o => o.issue === match.issue);
        }
      }
      node.current = refs.findLast(o => o.language === (en ? 'en' : 'zh')) || refs.at(-1);
      return true;
    });
    active = new Set(visible.map(node => node.id));
    filterKey = key;
    listRows = null;
  }

  function filter() {
    clearTimeout(searchTimer);
    if (window.scrollY > 0 && surface.ariaBusy !== 'true') window.scrollTo(0, 0);
    results.ariaBusy = 'false';
    const query = normalize(search.value.trim());
    const issue = Number(issuePicker.value);
    const topic = topicPicker.value;
    for (const button of topicOptions.children) button.setAttribute('aria-pressed', button.value === topic);
    clearFilters.hidden = !query && !issue && !topic;
    syncURL();
    if (state.view === 'time') return;
    updateMatches(query, issue, topic);
    const amount = number.format(visible.length);
    $('visible-count').textContent = label(amount + ' 条链接', amount + (visible.length === 1 ? ' link' : ' links'));
    renderList();
    suggestion = state.view === 'map' && !results.hidden ? pickLink() : null;
    shuffle.hidden = visible.length < 2;
    spinButton.hidden = !results.hidden;
    showMessage(visible.length ? '' : label('没有匹配的链接', 'No links found'));
    clearPreview();
    if (state.view === 'cloud') renderCloud();
    if (state.view === 'map') fit();
  }
  function setView(view) {
    turning = transition = null;
    clearTimeout(timer);
    overGlobe = false;
    state.view = view;
    root.dataset.mode = view;
    surface.hidden = view === 'time';
    const timeline = $('time-view');
    timeline.hidden = view !== 'time';
    if (!timeline.hidden && !timeline.dataset.ready) {
      initWeeklyTime(timeline, data, en);
      timeline.dataset.ready = 'true';
    }
    updateGroupToggle();
    root.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.view === view));
    ['map', 'cloud'].forEach((name) => { $(`${name}-view`).hidden = name !== view; });
    filter();
    if (view === 'map') resize();
  }
  function cloudWords() {
    if (visible.length === nodes.length) return data.words;
    const counts = new Map();
    for (const node of visible) {
      for (const word of node.cloudKeywords) counts.set(word, (counts.get(word) || 0) + 1);
    }
    return data.words.filter(word => counts.has(word.text))
      .map(word => ({ text: word.text, count: counts.get(word.text) }))
      .sort((a, b) => b.count - a.count);
  }

  let cloudLayout;
  // Rotate one shared spiral for each word instead of computing trigonometry
  // for every candidate position.
  let spiral;
  function renderCloud() {
    const w = cloud.clientWidth, h = cloud.clientHeight;
    if (!w || !h) return;
    if (cloudLayout?.links === visible && cloudLayout.w === w && cloudLayout.h === h) return;
    cloudLayout = { links: visible, w, h };
    cloud.replaceChildren();
    const words = cloudWords();
    if (!words.length) return;
    const rectangles = [], max = words[0].count, min = words.at(-1).count;
    const baseSize = (word) => {
      const weight = (Math.sqrt(word.count) - Math.sqrt(min)) / (Math.sqrt(max) - Math.sqrt(min) || 1);
      return (w < 500 ? 14 : 18) + weight * (w < 500 ? 27 : 46);
    };
    // Measure the actual edition's words: English labels need more room than Chinese labels.
    const family = getComputedStyle(cloud).fontFamily;
    ctx.save();
    const textArea = words.reduce((area, word) => {
      const size = baseSize(word);
      ctx.font = `${size}px ${family}`;
      return area + (ctx.measureText(word.text).width + 20) * (size * 1.1 + 12);
    }, 0);
    ctx.restore();
    const fontScale = Math.min(1.1, Math.sqrt(w * h * .44 / textArea));
    const buttons = words.map((word, i) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = word.text;
      button.style.fontSize = `${Math.max(14, Math.round(baseSize(word) * fontScale))}px`;
      button.style.color = 'var(--topic-' + topics[i % topics.length].id + ')';
      button.setAttribute('aria-label', label(`${word.text}，${word.count} 条链接`, `${word.text}, ${word.count} links`));
      return button;
    });
    // Measure the entire cloud in one layout pass before positioning the words.
    cloud.append(...buttons);
    const sizes = buttons.map(button => [button.offsetWidth + 8, button.offsetHeight + 6]);
    // Check only rectangles in horizontal bands crossed by the candidate.
    const band = y => Math.floor(y / 32);
    const bands = Array.from({ length: band(h) + 1 }, () => []);
    function overlaps(x, y, right, bottom) {
      for (let row = band(y); row <= band(bottom); row++) {
        for (const box of bands[row]) {
          if (x < box.x + box.w && right > box.x && y < box.y + box.h && bottom > box.y) return true;
        }
      }
      return false;
    }
    spiral ??= Array.from({ length: 1800 }, (_, i) => {
      const r = i * .27;
      return { x: Math.cos(r) * r, y: Math.sin(r) * r };
    });
    const stretch = Math.sqrt(w / h);
    buttons.forEach((button, i) => {
      const word = words[i];
      const [bw, bh] = sizes[i];
      let placement;
      const cos = Math.cos(i * .35), sin = Math.sin(i * .35);
      for (const point of spiral) {
        const x = w / 2 + (point.x * cos - point.y * sin) * stretch - bw / 2;
        const y = h / 2 + (point.x * sin + point.y * cos) / stretch - bh / 2;
        if (x < 8 || x + bw > w - 8 || y < 8 || y + bh > h - 8) continue;
        if (((x + bw / 2) / w - .5) ** 2 + ((y + bh / 2) / h - .5) ** 2 > .22) break;
        if (overlaps(x, y, x + bw, y + bh)) continue;
        placement = { x, y, w: bw, h: bh }; break;
      }
      if (!placement) { button.remove(); return; }
      for (let row = band(placement.y); row <= band(placement.y + bh); row++) bands[row].push(placement);
      rectangles.push({ ...placement, button });
      button.addEventListener('click', () => {
        state.term = word.text;
        search.value = word.text;
        setView('list');
        results.focus({ preventScroll: true });
      });
    });
    // Fit the packed words to the whole surface while preserving their relative sizes and gaps.
    if (rectangles.length) {
      const left = Math.min(...rectangles.map((box) => box.x));
      const top = Math.min(...rectangles.map((box) => box.y));
      const packedWidth = Math.max(...rectangles.map((box) => box.x + box.w)) - left;
      const packedHeight = Math.max(...rectangles.map((box) => box.y + box.h)) - top;
      const scale = Math.min(1.25, (w - 12) / packedWidth, (h - 16) / packedHeight);
      rectangles.forEach((box) => {
        box.button.style.left = `${(w - packedWidth * scale) / 2 + (box.x - left) * scale}px`;
        box.button.style.top = `${(h - packedHeight * scale) / 2 + (box.y - top) * scale}px`;
        box.button.style.transformOrigin = 'top left';
        box.button.style.transform = `scale(${scale})`;
      });
    }
  }
  function clearPreview() {
    pendingHover = null;
    state.selected = null; state.hover = null; state.highlight = '';
    canvas.style.cursor = '';
    renderPreview(null);
    scheduleDraw();
  }
  function renderPreview(node) {
    if (!root.hasAttribute('data-immersive')) node ??= suggestion;
    if (!node && preview.hidden) return;
    for (const topic of topics) topic.button.classList.toggle('lit', topic.id === node?.topic);
    preview.hidden = !node;
    if (!node) return;
    preview.style.setProperty('--topic', 'var(--topic-' + node.topic + ')');
    $('preview-topic').textContent = topicName(node.category);
    $('preview-issue').href = new URL(node.current.url).pathname;
    $('preview-issue').textContent = issueName(node.current.issue);
    $('preview-title').href = href(node);
    $('preview-title').title = node.domain;
    $('preview-title').textContent = title(node);
    $('preview-description').textContent = description(node);
    preview.classList.toggle('glance', node === state.hover);
    release.hidden = !state.selected;
  }

  function pickLink(exclude) {
    const choices = visible.filter(item => item !== exclude);
    // Prefer a standalone title with a short description for the first visit.
    const short = choices.filter(item => title(item).length <= 42 &&
      description(item).length > 0 && description(item).length <= (en ? 150 : 78) &&
      item.current.group == null);
    const pool = short.length ? short : choices;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function select(node) {
    pendingHover = null;
    moved = true;
    reveal([node]);
    state.hover = null;
    state.selected = node;
    renderPreview(node);
    scheduleDraw();
  }
  release.onclick = () => {
    if (!results.hidden) suggestion = state.selected;
    clearPreview();
    canvas.focus({ preventScroll: true });
  };
  shuffle.onclick = () => {
    if (visible.length < 2) return;
    select(pickLink(state.selected || suggestion));
    canvas.focus({ preventScroll: true });
  };
  function reset() {
    state.term = '';
    search.value = '';
    topicPicker.value = '';
    issuePicker.value = '';
    filter();
  }
  function zoom(multiplier, x = centerX(), y = centerY()) {
    if (!globe || !radius) return;
    const next = Math.max(.55, Math.min(5, state.scale * multiplier));
    turning = null;
    if (state.grouped) {
      const ratio = next / state.scale;
      state.x = x - width / 2 - (x - centerX()) * ratio;
      state.y = y - height / 2 - (y - centerY()) * ratio;
      if (next <= 1) state.x = state.y = 0;
    } else {
      // Change the viewing direction by the angle subtended by the cursor
      // so the same part of the sphere stays under a zoom gesture.
      const dx = x - centerX(), dy = y - centerY(), d = Math.hypot(dx, dy);
      if (d && d < radius * state.scale) {
        const angle = Math.asin(Math.min(1, d / (radius * next))) - Math.asin(d / (radius * state.scale));
        globe.turn(dx / d * angle, dy / d * angle);
        moved = true;
      }
    }
    state.scale = next;
    clearHover();
    scheduleDraw();
  }
  function local(event) {
    const box = canvasBox || (canvasBox = canvas.getBoundingClientRect());
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }
  function clearHover() {
    pendingHover = null;
    state.hover = null;
    canvas.style.cursor = '';
    renderPreview(state.selected);
  }
  function over(p) {
    return Math.hypot(p.x - centerX(), p.y - centerY()) < radius * state.scale + 6;
  }
  canvas.addEventListener('pointerenter', event => {
    canvasBox = canvas.getBoundingClientRect();
    overGlobe = over(local(event));
  });
  window.addEventListener('scroll', () => { canvasBox = null; }, { passive: true });
  canvas.addEventListener('pointerdown', event => {
    if (!globe || event.button !== 0) return;
    canvasBox = canvas.getBoundingClientRect();
    pendingHover = turning = null;
    const p = local(event);
    pointers.set(event.pointerId, p);
    canvas.setPointerCapture(event.pointerId);
    drag = { ...p, time: event.timeStamp, moved: false, pan: state.grouped && state.scale > 1 && !globe.hit(visible, p.x, p.y) };
    if (pointers.size === 2) {
      clearPreview();
      const [a, b] = pointers.values();
      drag.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', event => {
    const p = local(event);
    overGlobe = over(p);
    if (pointers.has(event.pointerId)) {
      const old = pointers.get(event.pointerId);
      pointers.set(event.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = pointers.values(), distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (drag.pinch) zoom(distance / drag.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        drag.pinch = distance;
        drag.moved = true;
        return;
      }
      if (!drag.moved) {
        if (Math.hypot(p.x - drag.x, p.y - drag.y) < 4) return;
        drag.moved = true;
        canvas.classList.add('is-dragging');
        clearPreview();
      }
      const dx = p.x - old.x, dy = p.y - old.y;
      if (drag.pan) {
        state.x += dx;
        state.y += dy;
      } else {
        const size = radius * state.scale * (state.grouped ? .45 : .88);
        globe.turn(dx / size, dy / size);
        const factor = 1 / (size * Math.max(8, event.timeStamp - drag.time));
        drag.vx = dx * factor;
        drag.vy = dy * factor;
      }
      drag.time = event.timeStamp;
      moved = true;
      scheduleDraw();
      return;
    }
    if (!state.selected && event.pointerType !== 'touch') {
      pendingHover = p;
      scheduleDraw();
    }
  });
  function endPointer(event) {
    if (!pointers.delete(event.pointerId)) return;
    const p = local(event);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup' && !drag.moved && !transition) {
      const node = globe.hit(visible, p.x, p.y);
      if (node && (event.metaKey || event.ctrlKey)) window.open(href(node), '_blank', 'noopener,noreferrer');
      else if (node && node !== state.selected) select(node);
      else clearPreview();
    } else if (event.type === 'pointerup' && !reducedMotion.matches && drag.vx != null && event.timeStamp - drag.time < 70) {
      const coast = Math.min(95, .65 / Math.hypot(drag.vx, drag.vy));
      rotateBy(drag.vx * coast, drag.vy * coast, 320);
    }
    if (pointers.size) {
      const [point] = pointers.values();
      drag = { ...point, time: event.timeStamp, moved: true };
    } else {
      drag = null;
      canvas.classList.remove('is-dragging');
    }
    scheduleDraw();
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => {
    overGlobe = false;
    clearHover();
    scheduleDraw();
  });
  document.addEventListener('visibilitychange', scheduleDraw);
  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !root.hasAttribute('data-immersive') && document.documentElement.scrollHeight > window.innerHeight + 1) return;
    event.preventDefault();
    const p = local(event);
    zoom(Math.exp(-event.deltaY * .0015), p.x, p.y);
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.shiftKey) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) toggleSpin();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Escape', '+', '-', '=', '0'].includes(event.key)) event.preventDefault();
    if (event.key === 'Escape' && root.hasAttribute('data-immersive')) return;
    if (event.key === 'Escape') {
      if (state.selected) clearPreview();
      else reset();
    } else if (event.key === '+' || event.key === '=') zoom(1.3);
    else if (event.key === '-') zoom(1 / 1.3);
    else if (event.key === '0') { clearPreview(); fit(); }
    else if (event.key === 'Enter' && !preview.hidden) $('preview-title').click();
    else if (event.key.startsWith('Arrow') && visible.length) {
      const step = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
      const current = Math.max(step < 0 ? 0 : -1, visible.indexOf(state.selected || suggestion));
      const node = visible[(current + step + visible.length) % visible.length];
      select(node);
    }
  });
  root.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => { if (data) setView(button.dataset.view); }));
  groupToggle.addEventListener('click', toggleGrouping);
  $('zoom-in').onclick = () => zoom(1.3);
  $('zoom-out').onclick = () => zoom(1 / 1.3);
  function immersive(open) {
    pendingHover = null;
    state.hover = null;
    root.toggleAttribute('data-immersive', open);
    focusMap.ariaPressed = open;
    focusMap.title = (open ? label('退出沉浸地图', 'Exit immersive map') : label('沉浸地图', 'Immersive map')) + ' (Shift + Enter)';
    for (const el of [document.querySelector('#mast'), root.querySelector('.discovery-toolbar'), legend, results]) el.inert = open;
    canvasBox = null;
    resize();
    renderPreview(state.selected);
    (open ? canvas : focusMap).focus({ preventScroll: true });
  }
  focusMap.onclick = () => immersive(!root.hasAttribute('data-immersive'));
  document.addEventListener('keydown', event => {
    if (state.view !== 'map' || !data || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input,select,textarea,[contenteditable]') || document.querySelector('dialog[open], #shortcut-overlay:not([hidden]), #theme-panel:not([hidden])')) return;
    const open = root.hasAttribute('data-immersive');
    if (event.key === 'Escape' && open) immersive(false);
    if ((event.key === 'f' || event.key === 'Enter' && event.shiftKey) && !event.repeat && visible.length) {
      event.preventDefault();
      immersive(!open);
    }
  });
  resetMap.addEventListener('click', () => {
    clearPreview();
    fit();
    canvas.focus({ preventScroll: true });
  });
  reducedMotion.addEventListener('change', () => {
    spinning = !reducedMotion.matches;
    updateSpin();
    if (!spinning) {
      turning = transition = null;
      groupProgress = Number(state.grouped);
    }
    scheduleDraw();
  });
  searchUI.bind(search, results, query => {
    clearTimeout(searchTimer);
    state.term = '';
    if (!data) return;
    if (!query) { filter(); return; }
    results.ariaBusy = 'true';
    searchTimer = setTimeout(filter, 32);
  });
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && event.target === search) {
      event.preventDefault(); if (data) reset(); search.blur();
    }
  });
  new ResizeObserver(([entry]) => {
    root.style.setProperty('--tools-height', entry.target.offsetHeight + 'px');
  }).observe(root.querySelector('.discovery-toolbar'));
  new ResizeObserver(() => { if (!data) return; if (state.view === 'map') resize(); }).observe($('map-view'));
  new ResizeObserver(() => { if (data && state.view === 'cloud') renderCloud(); }).observe(cloud);
  new MutationObserver(() => {
    colors();
    scheduleDraw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-xian-theme', 'data-xian-palette'] });
  async function init() {
    try {
      data = await searchUI.load();
      topics = data.topics.map(topic => ({ ...topic }));
      colors();
      data.words = data.words[en ? 'en' : 'cn'];
      for (const link of data.links) link.cloudKeywords = en ? link.keywordsEn : link.keywordsCn;
      buildMap();
      buildLegend();
      setupFilters();
      groupToggle.disabled = false;
      surface.setAttribute('aria-busy', 'false');
    } catch (error) {
      surface.setAttribute('aria-busy', 'false');
      showMessage(label('加载失败，请刷新重试。', 'Could not load links. Refresh to retry.'));
      console.error(error);
    }
  }
  init();
})();
