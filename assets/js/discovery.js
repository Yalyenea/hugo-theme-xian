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
  const message = $('discovery-message');
  const legend = $('topics');
  const total = $('map-total');
  const resetMap = $('reset-map');
  const count = $('map-count');
  const number = new Intl.NumberFormat(document.documentElement.lang);
  const groupToggle = $('group-toggle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointers = new Map();
  const state = { view: 'map', grouped: false, query: '', term: '', topic: '', highlight: '', selected: null, hover: null, scale: 1, x: 0, y: 0 };
  let data, nodes = [], byDate = [], visible = [], topics = [], palette = [];
  let width = 0, height = 0, frame = 0, drag, searchTimer, canvasBox = null;
  let groupProgress = 0, transition, radius = 0;
  let active = new Set();
  const TAU = Math.PI * 2;
  const topicName = (topic) => en ? topic.nameEn : topic.name;
  const title = (node) => en && node.titleEn ? node.titleEn : node.title;
  const description = (node) => en && node.descriptionEn ? node.descriptionEn : node.description;
  const { normalize } = searchUI;
  function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
    // Mix the final bits so adjacent candidate seeds do not trace similar arcs.
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
    value ^= value >>> 16;
    return (value >>> 0) / 4294967296;
  }
  function colors() {
    const style = getComputedStyle(document.documentElement);
    const dark = document.documentElement.dataset.xianTheme === 'dark';
    palette = topics.map((topic) => {
      const hex = parseInt(topic.color.slice(1), 16);
      const channels = [hex >> 16, (hex >> 8) & 255, hex & 255];
      return `rgb(${channels.map((value) => dark ? Math.round(value * .7 + 255 * .3) : value).join(',')})`;
    });
    topics.forEach((topic, i) => {
      topic.colorCSS = palette[i];
      root.style.setProperty('--topic-' + topic.id, palette[i]);
    });
    return {
      fontBody: style.getPropertyValue('--font-body').trim(),
      bgColor: style.getPropertyValue('--bg-color').trim(),
      textColor: style.getPropertyValue('--text-color').trim(),
    };
  }
  let theme, pendingHover;
  let needsDraw = false;
  function scheduleDraw(hoverOnly = false) {
    if (state.view !== 'map') return;
    if (!hoverOnly) needsDraw = true;
    if (frame) return;
    frame = requestAnimationFrame((time) => {
      frame = 0;
      advanceLayout(time);
      if (pendingHover) {
        const node = hit(pendingHover.x, pendingHover.y);
        pendingHover = null;
        if (state.hover !== node) {
          state.hover = node;
          preview.classList.remove('touch');
          canvas.style.cursor = node ? 'pointer' : 'grab';
          renderPreview(node || state.selected);
        } else if (!transition && !needsDraw) {
          return;
        }
      }
      needsDraw = false;
      draw();
      if (transition) scheduleDraw();
    });
  }
  function screen(node) { return { x: node.x * state.scale + state.x, y: node.y * state.scale + state.y }; }
  let hitGrid;
  function applyLayout() {
    hitGrid = null;
    nodes.forEach((node) => {
      node.x = node.mergedX + (node.groupedX - node.mergedX) * groupProgress;
      node.y = node.mergedY + (node.groupedY - node.mergedY) * groupProgress;
    });
  }
  function advanceLayout(time) {
    if (!transition) return;
    const progress = Math.min(1, (time - transition.started) / transition.duration);
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    groupProgress = transition.from + (transition.to - transition.from) * eased;
    applyLayout();
    if (transition.cameraFrom) ['scale', 'x', 'y'].forEach((key) => {
      state[key] = transition.cameraFrom[key] + (transition.cameraTo[key] - transition.cameraFrom[key]) * eased;
    });
    if (progress === 1) transition = null;
  }
  function finishTransition() {
    if (transition?.cameraFrom) Object.assign(state, transition.cameraTo);
    transition = null;
    groupProgress = state.grouped ? 1 : 0;
    applyLayout();
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
  }
  function cameraFor() {
    return { scale: 1, x: width / 2, y: height / 2 };
  }
  function fit() {
    if (!nodes.length || !width || !height) return;
    finishTransition();
    Object.assign(state, cameraFor());
    scheduleDraw();
  }
  function updateGroupToggle() {
    groupToggle.hidden = state.view !== 'map';
    $('visible-count').classList.toggle('sr-only', state.view === 'map' && !state.grouped);
    groupToggle.setAttribute('aria-pressed', String(state.grouped));
    groupToggle.textContent = state.grouped ? label('合拢', 'Merge') : label('分组', 'Group');
    groupToggle.setAttribute('aria-label', state.grouped ? label('合拢为一个圆', 'Merge into one circle') : label('按分类分组', 'Group by topic'));
  }
  function toggleGrouping() {
    if (!data || !nodes.length) return;
    state.grouped = !state.grouped;
    updateGroupToggle();
    clearPreview();
    if (reducedMotion.matches) { fit(); return; }
    // Keep the current position and camera when reversing an unfinished transition.
    const to = state.grouped ? 1 : 0;
    transition = { from: groupProgress, to, started: performance.now(), duration: 720 * Math.max(.25, Math.abs(to - groupProgress)),
      cameraFrom: { scale: state.scale, x: state.x, y: state.y }, cameraTo: cameraFor() };
    scheduleDraw();
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    canvasBox = box;
    if (!box.width || !box.height) return;
    if (width === box.width && height === box.height) { scheduleDraw(); return; }
    finishTransition();
    width = box.width; height = box.height;
    projectMap();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    fit();
  }
  function projectMap() {
    radius = Math.min(width, height) * .455;
    // The largest topic sits in the middle, with the six others around it.
    const largest = Math.max(...topics.map(topic => topic.count));
    const inner = topics.find(topic => topic.count === largest);
    // Place the larger neighbours on alternating sides of the centre.
    const rest = topics.filter(topic => topic !== inner).sort((a, b) => b.count - a.count);
    const satellites = rest.filter((_, i) => i % 2 === 0).concat(rest.filter((_, i) => i % 2).reverse());
    const unit = radius / 3.18;
    topics.forEach(topic => {
      const angle = satellites.indexOf(topic) * 2 * Math.PI / satellites.length - Math.PI / 2;
      const offset = topic === inner ? 0 : unit * 2.14;
      topic.radius = unit * Math.sqrt(topic.count / largest);
      topic.x = offset * Math.cos(angle);
      topic.y = offset * Math.sin(angle);
    });
    nodes.forEach(node => {
      const topic = node.category;
      node.mergedX = node.mx * radius;
      node.mergedY = node.my * radius;
      node.groupedX = topic.x + node.sx * topic.radius;
      node.groupedY = topic.y + node.sy * topic.radius;
    });
    applyLayout();
  }

  function buildMap() {
    // Divide the ring by topic, assigning each track in proportion to its area.
    const turns = Math.max(5, Math.round(Math.sqrt(data.links.length / 7)));
    let angle = -Math.PI / 2;
    const gap = .036;
    const span = (2 * Math.PI - topics.length * gap) / data.links.length;
    const hub = .39;
    nodes = topics.flatMap(topic => {
      const links = data.links.filter(link => link.topic === topic.id);
      topic.count = links.length;
      topic.start = angle + gap / 2;
      topic.end = topic.start + topic.count * span;
      angle = topic.end + gap / 2;
      const area = r => (r * r - hub * hub) / (1 - hub * hub);
      const points = [];
      for (let row = 0; row < turns; row++) {
        const step = (1 - hub) / turns;
        const r = hub + step * (row + .5);
        const end = Math.round(area(r + step / 2) * topic.count);
        const start = points.length;
        for (let i = start; i < end; i++) {
          const link = links[i];
          const a = topic.start + (i - start + .4 + .2 * (row % 2)) / (end - start) * (topic.end - topic.start) + (1 - r) * .42;
          const dist = Math.sqrt((i + .5) / topic.count);
          const spiral = i * Math.PI * (3 - Math.sqrt(5));
          // Search already owns these records. Share them without extending its search text.
          Object.assign(link, { category: topic, depth: hash(link.id),
            mx: r * Math.cos(a), my: r * Math.sin(a),
            sx: dist * Math.cos(spiral), sy: dist * Math.sin(spiral),
            keywordText: normalize(link.keywords.join(' ')) });
          points.push(link);
        }
      }
      return points;
    });
    // Associations use only recorded domains and keywords, weighted toward more specific matches.
    const groups = new Map();
    nodes.forEach((node, index) => {
      node.order = index;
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
  function draw() {
    if (state.view !== 'map' || !width || !data) return;
    ctx.clearRect(0, 0, width, height);
    const size = radius * state.scale;
    const pointSize = Math.max(.62, Math.min(4.2, size * .009));
    const centered = state.scale === 1 && Math.abs(state.x - width / 2) < 1 && Math.abs(state.y - height / 2) < 1;
    total.hidden = !centered || groupProgress > .01;
    resetMap.hidden = centered || Boolean(transition);
    if (groupProgress < 1) {
      for (const topic of topics) {
        ctx.globalAlpha = (1 - groupProgress) * (state.highlight && state.highlight !== topic.id ? .15 : .74);
        ctx.strokeStyle = topic.colorCSS;
        ctx.lineWidth = state.highlight === topic.id ? 2.4 : 1.1;
        ctx.beginPath();
        ctx.arc(state.x, state.y, size * 1.028, topic.start, topic.end);
        ctx.stroke();
      }
    }
    const focused = state.hover || state.selected;
    const related = focused ? new Set(relatedTo(focused).filter(node => active.has(node.id))) : null;
    if (focused && active.has(focused.id)) {
      const p = screen(focused);
      ctx.lineWidth = .7; ctx.globalAlpha = .28;
      ctx.strokeStyle = focused.category.colorCSS;
      related.forEach((node) => {
        const q = screen(node);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      });
    }
    let lastFill = '';
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const px = node.x * state.scale + state.x;
      const py = node.y * state.scale + state.y;
      if (px < -15 || px > width + 15 || py < -15 || py > height + 15) continue;
      const selected = state.selected === node;
      const hovered = state.hover === node;
      const connected = related?.has(node);
      const match = active.has(node.id);
      const muted = state.highlight && node.topic !== state.highlight;
      const dot = pointSize * (.72 + .5 * node.depth);
      const enlarged = visible.length < 80 && match;
      const isolated = visible.length <= 5 && match;
      const r = selected || hovered || isolated ? 4 : connected || enlarged ? Math.max(2.7, dot) : dot;
      const opacity = .6 + .4 * node.depth;
      ctx.globalAlpha = !match || muted ? .12 : selected || hovered || connected || isolated ? 1 : opacity * (focused ? .53 : 1);
      const color = node.category.colorCSS;
      if (color !== lastFill) {
        ctx.fillStyle = color;
        lastFill = color;
      }
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
      if (selected || hovered || isolated) {
        ctx.globalAlpha = .5; ctx.lineWidth = 1;
        ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(px, py, r + 5, 0, TAU); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (groupProgress > 0 && visible.length === nodes.length) {
      // Small names identify the regions without adding panels or drawing boundaries.
      ctx.font = `${width < 600 ? 11 : 12}px ${theme.fontBody}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.bgColor;
      ctx.fillStyle = theme.textColor;
      topics.forEach((topic) => {
        const p = screen(topic);
        if (p.x < 12 || p.x > width - 12 || p.y < 12 || p.y > height - 12) return;
        ctx.globalAlpha = groupProgress * (focused && focused.topic !== topic.id ? .3 : .8);
        const name = width < 470 ? topicName(topic).split(' & ')[0] : topicName(topic);
        const half = ctx.measureText(name).width / 2 + 3;
        const x = Math.min(width - half, Math.max(half, p.x));
        ctx.strokeText(name, x, p.y);
        ctx.fillText(name, x, p.y);
      });
      ctx.globalAlpha = 1;
    }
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
      function highlight(id) {
        state.highlight = id;
        scheduleDraw();
      }
      button.onpointerenter = button.onfocus = () => highlight(topic.id);
      button.onpointerleave = button.onblur = () => highlight('');
      button.onclick = () => {
        clearTimeout(searchTimer);
        state.highlight = '';
        results.ariaBusy = 'false';
        state.topic = topic.id;
        search.value = topicName(topic);
        filter();
        results.focus({ preventScroll: true });
      };
      legend.append(button);
    }
  }
  const results = $('results');
  function renderList() {
    const list = state.view === 'list';
    const show = list || Boolean(state.query.trim() || state.term || state.topic);
    legend.hidden = show || state.view !== 'map';
    surface.classList.toggle('split', show && !list && visible.length > 0);
    surface.classList.toggle('empty', !visible.length);
    results.hidden = !show || !visible.length;
    results.replaceChildren();
    if (results.hidden) return;
    const ordered = byDate.filter(node => active.has(node.id));
    let offset = 0;
    const more = document.createElement('button');
    more.textContent = label('显示更多', 'Show more');
    function batch() {
      more.remove();
      const fragment = document.createDocumentFragment();
      for (const node of ordered.slice(offset, offset + 24)) {
        const issue = document.createElement('a');
        const occurrence = node.occurrences.findLast(item => item.language === (en ? 'en' : 'zh')) || node.occurrences.at(-1);
        issue.href = new URL(occurrence.url).pathname;
        issue.textContent = 'Weekly #' + occurrence.issue;
        const row = searchUI.row({
          url: node.url, title: title(node), text: description(node), label: node.domain
        }, state.topic ? '' : search.value.trim(), issue);
        row.style.setProperty('--topic', 'var(--topic-' + node.topic + ')');
        row.onpointerenter = () => { state.hover = node; scheduleDraw(); };
        row.onpointerleave = () => { state.hover = null; scheduleDraw(); };
        fragment.append(row);
      }
      offset += 24;
      if (offset < ordered.length) fragment.append(more);
      results.append(fragment);
    }
    more.onclick = batch;
    batch();
    results.scrollTop = 0;
  }
  function filter() {
    const query = normalize(state.query.trim());
    hitGrid = null;
    visible = nodes.filter(node => (!state.topic || node.topic === state.topic) &&
      (!state.term || node.cloudKeywords.includes(state.term)) && (!query || node.matches.includes(query) || node.keywordText.includes(query)));
    active = new Set(visible.map(node => node.id));
    const amount = number.format(visible.length);
    count.textContent = amount;
    if (en) total.querySelector('span').textContent = visible.length === 1 ? 'Weekly link' : 'Weekly links';
    $('visible-count').textContent = label(amount + ' 条链接', amount + (visible.length === 1 ? ' link' : ' links'));
    renderList();
    showMessage(visible.length ? '' : label('没有匹配的链接', 'No links found'));
    clearPreview();
    if (state.view === 'cloud') renderCloud();
    if (state.view === 'map') fit();
  }
  function setView(view) {
    finishTransition();
    state.view = view;
    root.dataset.mode = view;
    renderList();
    updateGroupToggle();
    root.querySelectorAll('[data-view]').forEach((button) => button.setAttribute('aria-pressed', button.dataset.view === view));
    ['map', 'cloud'].forEach((name) => { $(`${name}-view`).hidden = name !== view; });
    clearPreview();
    if (view === 'map') { resize(); fit(); }
  }
  // ResizeObserver handles the first layout when switching to the cloud.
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
    const counts = new Map();
    for (const node of visible) {
      for (const word of node.cloudKeywords) counts.set(word, (counts.get(word) || 0) + 1);
    }
    const words = data.words.filter(word => counts.has(word.text))
      .map(word => ({ text: word.text, count: counts.get(word.text) }))
      .sort((a, b) => b.count - a.count);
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
        state.topic = ''; state.term = word.text; state.query = ''; search.value = word.text; setView('map'); filter(); canvas.focus({ preventScroll: true });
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
    renderPreview(null);
    scheduleDraw();
  }
  function renderPreview(node) {
    if (!node && preview.hidden) return;
    for (const topic of topics) topic.button.classList.toggle('lit', topic.id === node?.topic);
    preview.hidden = !node;
    if (!node) return;
    const p = screen(node);
    preview.style.left = p.x > width / 2 ? '8px' : 'auto';
    preview.style.right = p.x > width / 2 ? 'auto' : '8px';
    preview.style.top = p.y > height / 2 ? '8px' : 'auto';
    preview.style.bottom = p.y > height / 2 ? 'auto' : '8px';
    $('preview-title').href = node.url;
    $('preview-title').textContent = title(node);
    $('preview-description').textContent = description(node);
    $('preview-domain').textContent = `${node.domain} · ${topicName(node.category)}`;
  }
  function select(node, open = false) {
    pendingHover = null;
    state.selected = node; renderPreview(node); scheduleDraw();
    if (open) window.open(node.url, '_blank', 'noopener,noreferrer');
  }
  function reset() {
    clearTimeout(searchTimer); results.ariaBusy = 'false'; state.query = ''; state.term = ''; state.topic = ''; search.value = ''; filter();
  }
  // Index in map coordinates so panning and zooming can reuse the same cells.
  const cellSize = 16;
  function hit(x, y) {
    let closest = null, distance = 13 * 13;
    function check(node) {
      const dx = node.x * state.scale + state.x - x;
      const dy = node.y * state.scale + state.y - y;
      const d = dx * dx + dy * dy;
      if (d < distance || (d === distance && closest && node.order < closest.order)) {
        closest = node;
        distance = d;
      }
    }
    if (transition || visible.length < 80) {
      visible.forEach(check);
      return closest;
    }
    const cell = value => Math.floor(value / cellSize);
    if (!hitGrid) {
      hitGrid = new Map();
      for (const node of visible) {
        const col = cell(node.x), row = cell(node.y);
        if (!hitGrid.has(col)) hitGrid.set(col, new Map());
        const column = hitGrid.get(col);
        if (!column.has(row)) column.set(row, []);
        column.get(row).push(node);
      }
    }
    const left = cell((x - state.x - 13) / state.scale);
    const right = cell((x - state.x + 13) / state.scale);
    const top = cell((y - state.y - 13) / state.scale);
    const bottom = cell((y - state.y + 13) / state.scale);
    for (let col = left; col <= right; col++) {
      const column = hitGrid.get(col);
      if (!column) continue;
      for (let row = top; row <= bottom; row++) column.get(row)?.forEach(check);
    }
    return closest;
  }
  function zoom(multiplier, x = width / 2, y = height / 2) {
    if (transition) transition.cameraFrom = null;
    const next = Math.max(.25, Math.min(8, state.scale * multiplier));
    const ratio = next / state.scale;
    state.x = x - (x - state.x) * ratio; state.y = y - (y - state.y) * ratio; state.scale = next;
    pendingHover = null; state.hover = null; renderPreview(state.selected); scheduleDraw();
  }
  function local(event) {
    const box = canvasBox || (canvasBox = canvas.getBoundingClientRect());
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }
  canvas.addEventListener('pointerenter', () => { canvasBox = canvas.getBoundingClientRect(); });
  window.addEventListener('scroll', () => { canvasBox = null; }, { passive: true });
  canvas.addEventListener('pointerdown', (event) => {
    if (!data || event.button !== 0) return;
    canvasBox = canvas.getBoundingClientRect();
    if (transition) transition.cameraFrom = null;
    clearPreview();
    const p = local(event); pointers.set(event.pointerId, p); canvas.setPointerCapture(event.pointerId);
    drag = { x: p.x, y: p.y, moved: false }; canvas.classList.add('is-dragging');
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      drag.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = local(event);
    if (pointers.has(event.pointerId)) {
      const old = pointers.get(event.pointerId); pointers.set(event.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (drag.pinch) zoom(distance / drag.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        drag.pinch = distance; drag.moved = true;
      } else {
        state.x += p.x - old.x; state.y += p.y - old.y;
        if (Math.hypot(p.x - drag.x, p.y - drag.y) > 4) drag.moved = true;
      }
      preview.hidden = true; scheduleDraw(); return;
    }
    pendingHover = p;
    scheduleDraw(true);
  });
  function endPointer(event) {
    const p = local(event), moved = drag?.moved;
    pointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (event.type === 'pointerup' && !moved) {
      const node = hit(p.x, p.y);
      if (node) {
        preview.classList.toggle('touch', event.pointerType === 'touch');
        select(node, event.pointerType !== 'touch');
      }
      else clearPreview();
    }
    if (!pointers.size) { drag = null; canvas.classList.remove('is-dragging'); }
    else { const remaining = [...pointers.values()][0]; drag = { ...remaining, moved: true }; }
  }
  canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { pendingHover = null; state.hover = null; renderPreview(state.selected); scheduleDraw(); });
  canvas.addEventListener('wheel', (event) => { event.preventDefault(); const p = local(event); zoom(Math.exp(-event.deltaY * .0015), p.x, p.y); }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (transition) transition.cameraFrom = null;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Escape', '+', '-', '=', '0'].includes(event.key)) event.preventDefault();
    if (event.key === 'Escape') reset();
    else if (event.key === '+' || event.key === '=') zoom(1.3);
    else if (event.key === '-') zoom(1 / 1.3);
    else if (event.key === '0') { clearPreview(); fit(); }
    else if (event.key === 'Enter' && state.selected) select(state.selected, true);
    else if (event.key.startsWith('Arrow') && visible.length) {
      const current = visible.findIndex((node) => node.id === state.selected?.id);
      const step = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
      const node = visible[(current + step + visible.length) % visible.length];
      const p = screen(node);
      if (p.x < 30 || p.x > width - 30 || p.y < 30 || p.y > height - 50) { state.x = width / 2 - node.x * state.scale; state.y = height / 2 - node.y * state.scale; }
      select(node);
    }
  });
  root.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => { if (data) setView(button.dataset.view); }));
  groupToggle.addEventListener('click', toggleGrouping);
  resetMap.addEventListener('click', () => {
    clearPreview();
    fit();
    canvas.focus({ preventScroll: true });
  });
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches && transition) fit(); });
  searchUI.bind(search, results, query => {
    clearTimeout(searchTimer);
    if (!data) return;
    if (!query) { reset(); return; }
    results.ariaBusy = 'true';
    searchTimer = setTimeout(() => {
      state.term = '';
      state.topic = '';
      state.query = query;
      filter();
      results.ariaBusy = 'false';
    }, 32);
  });
  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape' && event.target === search) {
      event.preventDefault(); if (data) reset(); search.blur();
    }
  });
  new ResizeObserver(() => { if (!data) return; if (state.view === 'map') resize(); }).observe($('map-view'));
  new ResizeObserver(() => { if (data && state.view === 'cloud') renderCloud(); }).observe(cloud);
  new MutationObserver(() => {
    theme = colors();
    scheduleDraw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-xian-theme'] });
  async function init() {
    try {
      data = await searchUI.load();
      topics = data.topics.map(topic => ({ ...topic }));
      theme = colors();
      data.words = data.words[en ? 'en' : 'cn'];
      for (const link of data.links) link.cloudKeywords = en ? link.keywordsEn : link.keywordsCn;
      buildMap();
      buildLegend();
      byDate = [...nodes].sort((a, b) => b.occurrences.at(-1).issue - a.occurrences.at(-1).issue);
      groupToggle.disabled = false;
      updateGroupToggle();
      state.query = search.value;
      surface.setAttribute('aria-busy', 'false');
      resize();
      filter();
    } catch (error) {
      surface.setAttribute('aria-busy', 'false');
      showMessage(label('加载失败，请刷新重试。', 'Could not load links. Refresh to retry.'));
      console.error(error);
    }
  }
  init();
})();
