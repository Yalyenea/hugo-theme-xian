function initWeeklyTime(view, data, en) {
  const $ = selector => view.querySelector(selector);
  const day = 86400000;
  const today = new Date();
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const language = en ? 'en' : 'zh';
  const issues = new Map(data.issues.map(i => [i.number, { ...i, links: [] }]));
  const archive = [];
  const months = new Map();
  function edition(item) {
    const ref = item.ref;
    const link = item.link;
    const english = ref.language === 'en';
    return {
      title: ref.title ?? (english ? link.titleEn : link.title),
      description: ref.description ?? (english ? link.descriptionEn : link.description),
      url: ref.href ?? link.url,
    };
  }

  // One URL can be in both translations, in several issues, or in several months.
  for (const link of data.links) {
    const refs = new Map();
    for (const ref of link.occurrences) {
      if (ref.language === language || !refs.has(ref.issue)) refs.set(ref.issue, ref);
    }
    let older;
    for (const ref of refs.values()) {
      const entry = { link, ref };
      issues.get(ref.issue).links.push(entry);
      const key = ref.date.slice(0, 7);
      if (!months.has(key)) months.set(key, new Map());
      months.get(key).set(link.id, entry);
      if (now - Date.parse(ref.date) >= 90 * day && (!older || older.ref.date < ref.date)) older = entry;
    }
    if (older) archive.push(older);
  }

  function rows(node, entries, showDate) {
    node.replaceChildren();
    for (const item of entries) {
      const { title, description, url } = edition(item);
      const row = document.createElement('div');
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = title;
      const p = document.createElement('p');
      p.textContent = description;
      const issue = document.createElement('a');
      issue.className = 'time-origin';
      issue.href = new URL(item.ref.url).pathname;
      issue.textContent = showDate ? item.ref.date.replaceAll('-', '.') + ' · ' + item.link.domain : item.link.domain;
      row.append(a, p, issue);
      node.append(row);
    }
  }

  const dates = [...issues.values()].filter(issue => issue.links.length);
  const prior = Date.UTC(today.getFullYear() - 1, today.getMonth(), today.getDate());
  const earlier = Date.UTC(today.getFullYear(), today.getMonth() - 6, today.getDate());
  const nearest = date => dates.reduce((a, b) => Math.abs(Date.parse(a.date) - date) <= Math.abs(Date.parse(b.date) - date) ? a : b);
  const anniversary = nearest(prior);
  const lastYear = Math.abs(Date.parse(anniversary.date) - prior) <= 4 * day;
  const issue = lastYear ? anniversary : nearest(earlier);
  const halfYear = Math.abs(Date.parse(issue.date) - earlier) <= 4 * day;
  $('#anniversary').textContent = lastYear ? (en ? 'A year ago' : '去年的这一周')
    : halfYear ? (en ? 'Six months ago' : '半年前的这一周') : (en ? 'From the archive' : '往期回看');
  const past = $('#past-issue');
  past.href = new URL(issue.links[0].ref.url).pathname;
  past.textContent = issue.date.replaceAll('-', '.') + ' · № ' + issue.number;
  const highlights = [];
  for (const entry of issue.links.sort((a, b) => a.ref.order - b.ref.order)) {
    if (!highlights.some(i => i.link.topic === entry.link.topic)) highlights.push(entry);
    if (highlights.length === 5) break;
  }
  rows($('#past-links'), highlights, false);
  let previous = new Set(highlights.map(i => i.link.id));
  function rediscover() {
    const pool = archive.filter(i => !previous.has(i.link.id));
    const picks = [];
    while (picks.length < 5 && pool.length) {
      picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    previous = new Set(picks.map(i => i.link.id));
    rows($('#time-picks'), picks, true);
  }
  $('#new-five').onclick = rediscover;
  rediscover();

  const series = [...months.keys()].sort().map(month => {
    const links = [...months.get(month).values()];
    const totals = data.topics.map(t => links.filter(i => i.link.topic === t.id).length);
    const sources = new Map();
    for (const { link } of links) sources.set(link.domain, (sources.get(link.domain) || 0) + 1);
    return { month, totals, count: links.length, sources: [...sources].sort((a, b) => b[1] - a[1]).slice(0, 3) };
  });
  const svg = $('.time-chart svg');
  const factor = 188 / Math.max(...series.map(s => s.count));
  const bottom = series.map(s => 100 + s.count * factor / 2);
  const x = i => (i + .5) * 1000 / series.length;
  function boundary(values, reverse) {
    const indexes = values.map((_, i) => i);
    if (reverse) indexes.reverse();
    let path = '';
    let prev = reverse ? 1000 : 0;
    for (const i of indexes) {
      const j = i + (reverse ? 1 : -1);
      const mid = (prev + x(i)) / 2;
      path += ' C' + mid + ' ' + (values[j] ?? values[i]) + ' ' + mid + ' ' + values[i] + ' ' + x(i) + ' ' + values[i];
      prev = x(i);
    }
    return path;
  }
  const labels = data.topics.map((topic, index) => {
    const top = bottom.map((y, i) => y - factor * series[i].totals[index]);
    const band = document.createElementNS(svg.namespaceURI, 'path');
    band.setAttribute('d', 'M0 ' + bottom[0] + boundary(bottom, false) + ' H1000 V' + top.at(-1) + boundary(top, true) + ' H0Z');
    band.setAttribute('fill', topic.color);
    svg.append(band);
    bottom.splice(0, bottom.length, ...top);
    const a = document.createElement('a');
    a.href = '?view=list&topic=' + topic.id;
    a.style.setProperty('--topic', topic.color);
    a.textContent = en ? topic.nameEn : topic.name;
    const count = document.createElement('span');
    a.append(count);
    a.onpointerenter = a.onfocus = () => band.classList.add('highlight');
    a.onpointerleave = a.onblur = () => band.classList.remove('highlight');
    $('#time-topics').append(a);
    return count;
  });
  const axis = $('.time-axis');
  const ticks = series.map(s => {
    const tick = document.createElement('span');
    tick.textContent = s.month.slice(5);
    axis.append(tick);
    return tick;
  });
  const input = $('#time-month');
  input.max = series.length - 1;
  input.value = input.max;
  function update() {
    const i = input.valueAsNumber;
    const point = series[i];
    input.setAttribute('aria-valuetext', point.month);
    $('.time-chart').style.setProperty('--x', x(i) / 10 + '%');
    $('#time-summary').textContent = point.month.replace('-', '.') + ' · ' + point.count + (en ? ' unique links' : ' 条独立链接');
    ticks.forEach((t, n) => t.classList.toggle('active', n === i));
    labels.forEach((el, n) => { el.textContent = point.totals[n]; });
    $('.time-sources').textContent = (en ? 'Frequent sources · ' : '常读网站 · ') + point.sources.map(([domain, count]) => domain + ' × ' + count).join('    ');
  }
  input.oninput = update;
  input.style.width = 100 - 100 / series.length + '%';
  update();
}
