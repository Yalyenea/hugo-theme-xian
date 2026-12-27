import { studio, mix, limit } from './studio.js';

// Typeset plain paragraphs together in a fixed measure, then read each line's
// right edge. Viewport changes must not move the peaks of a published piece.
const profiles = new Map();
function lineEnds(text) {
  if (profiles.has(text)) return profiles.get(text);
  const measure = document.createElement('div');
  measure.inert = true;
  measure.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;contain:strict;white-space:pre-line;overflow-wrap:anywhere;width:32em;font-size:16px';
  measure.textContent = text;
  document.body.append(measure);
  const range = document.createRange();
  range.selectNodeContents(measure);
  const width = measure.clientWidth;
  const ends = Array.from(range.getClientRects(), r => r.width / width).filter(v => v > 0);
  measure.remove();
  profiles.set(text, ends);
  return ends;
}

export function ink(canvas, options) {
  const { w, h, height, prose, dark } = options;
  const { ctx, rand, wash, disc, stroke, glow, motion } = studio(canvas, options, 302);
  const paper = dark ? '#242e32' : '#eee5cf';
  ctx.fillStyle = wash(0, h, dark ? '#354851' : '#e1d7bb', dark ? '#687776' : '#faf4e3', paper);
  ctx.fillRect(0, 0, w, height);
  const cx = w * .605, cy = h * .245;
  const radius = Math.min(w * .068, h * .095);
  glow(cx, cy, radius * 2, '#e88d5036');
  disc(cx, cy, radius, dark ? '#f69d77' : '#c75432');

  const sections = prose.map(lineEnds).filter(row => row.length);
  const layers = Math.min(7, 3 + sections.length);
  const palette = dark
    ? ['#809499', '#728689', '#576e70', '#435b5f', '#354950', '#283e43', '#203637']
    : ['#bdbbaa', '#a5afa3', '#849890', '#688581', '#486b68', '#355857', '#214342'];
  for (let j = 0; j < layers; j++) {
    const depth = j / (layers - 1);
    const row = [];
    for (let k = j; k < sections.length; k += layers) row.push(...sections[k]);
    const samples = row.length ? row : sections.length ? sections[j % sections.length] : [0, .2, .9, .3];
    const phase = j * .397;
    const span = w < 600 ? .58 : .86;
    const ridge = [];
    for (let x = 0; x <= w + 2; x += 2) {
      const u = x / w, pos = (u * span + phase) * samples.length;
      const i = Math.floor(pos), f = pos - i;
      const sample = offset => samples[(i + offset + samples.length) % samples.length];
      const smooth = f * f * (3 - 2 * f);
      const a = mix(sample(0), sample(1), smooth);
      const b = mix(sample(-1) + sample(1), sample(0) + sample(2), smooth) / 2;
      const p = mix(a, b, w < 600 ? .45 : .18);
      const flank = j % 2 === 0 ? .2 : .88;
      const edge = Math.exp(-((u - flank) ** 2) * (10 + depth * 14));
      const body = .3 + .63 * depth - (.14 + .26 * depth) * edge;
      const texture = Math.sin(38 * u + j) * .012 + Math.sin(u * 132) * .005 + rand(-.005, .005);
      ridge.push(Math.min(.977, body + (.74 - p) * (.14 + .15 * edge) + texture) * h);
    }
    const outline = new Path2D();
    outline.moveTo(0, h);
    ridge.forEach((y, i) => outline.lineTo(i * 2, y));
    outline.lineTo(w, h);
    const color = palette[Math.round(depth * 6)];
    const floor = Math.min(h, h * (.49 + depth * .55));
    ctx.fillStyle = wash(Math.min(...ridge), floor, color, paper);
    ctx.fill(outline);
    ctx.save();
    ctx.clip(outline);
    const count = 31 + Math.floor(depth * 18);
    for (let k = 0; k < count; k++) {
      const t = k / count, contour = new Path2D();
      const shift = Math.floor(18 * t * Math.sin(j + 1));
      ridge.forEach((y, i) => {
        const folded = ridge[Math.max(0, Math.min(i + shift, ridge.length - 1))];
        contour.lineTo(i * 2, mix(folded, floor, t) + Math.sin(t * 8 + i / 43) * 2.4);
      });
      ctx.globalAlpha = .62 * (1 - t);
      stroke(contour, color, .85);
    }
    ctx.restore();
    if (j < layers - 2) continue;
    for (let i = 0; i < ridge.length; i += Math.floor(rand(2, 6))) {
      const y = ridge[i], x = i * 2;
      if (y > h * .86 || rand() < .4) continue;
      const size = rand(3, h * .046);
      ctx.fillStyle = color;
      for (let step = 0; step < 5; step++) {
        const r = size * (.075 + step * .038);
        const pine = new Path2D();
        pine.moveTo(x, y - size + step * size * .15);
        pine.lineTo(x - r, y - size * .60 + step * size * .15);
        pine.lineTo(x + r, y - size * .64 + step * size * .15);
        ctx.fill(pine);
      }
    }
  }
  const fog = wash(.72 * h, h * .945, paper + '00', paper + 'ad', paper);
  ctx.fillStyle = fog;
  ctx.fillRect(0, .72 * h, w, .29 * h);
  for (let i = 0; i < w * 4; i++) {
    disc(rand(0, w), rand(0, h), rand(.18, .62), '#68462722');
  }

  function flock(progress, phase) {
    const scale = Math.min(1, w / 820);
    for (let i = 0; i < 7; i++) {
      const x = (.33 + progress * .46) * w - i * 21 * scale;
      const y = h * (.32 - progress * .13) + (i % 2 ? 12 : -7) * scale + i * 1.5;
      const wing = (5 + phase * Math.sin(i + phase * 2) * 3) * scale;
      const path = new Path2D();
      path.moveTo(x - scale * 9, y - wing);
      path.quadraticCurveTo(x - 3, y - wing, x, y);
      path.quadraticCurveTo(x + 3, y - wing, x + scale * 9, y - wing * .64);
      stroke(path, dark ? '#f8e8ce' : '#40382f', 1.1);
    }
  }
  const winter = options.month === 12 || options.month <= 2;
  const spring = options.month >= 3 && options.month <= 5;
  const drift = Array.from({ length: winter ? 72 : spring ? 14 : 0 },
    () => [rand(-.12, 1), rand(.05, .65), rand(.45, 1.15), rand(0, 6.28)]);
  return motion({
    tone: dark ? 'pine' : 'parchment', duration: 4,
    enter: () => drift.length > 0,
    input: (x, y, event, active) => event.type === 'pointerdown' && !active,
    paint(t) {
      ctx.globalAlpha = limit(t * 2) * limit(4 - t);
      flock(t / 4, 1.5 + Math.sin(t * 6));
      ctx.fillStyle = winter ? '#fbfdff' : dark ? '#f7bfad' : '#bb6564';
      for (const [u, v, scale, phase] of drift) {
        const turn = t * 2.1 + phase;
        const x = u * w + scale * (t * 29 + 13 * Math.sin(turn));
        const y = v * h + t * scale * 30 + Math.sin(turn * .65) * 6;
        ctx.beginPath();
        if (winter) ctx.arc(x, y, 1.45 * scale, 0, Math.PI * 2);
        else ctx.ellipse(x, y, 4.7 * scale, 2.3 * Math.abs(Math.cos(turn)), turn * .45, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  });
}
