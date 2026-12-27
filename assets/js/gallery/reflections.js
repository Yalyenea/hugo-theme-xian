import { studio, tau, limit, tint } from './studio.js';
import { sequence } from './sequence.js';

const { min, max, sin, cos, exp, abs } = Math;

// A soft band of dust and a darker rift share the same curved axis.
function galaxy(g, w, depth, seed, density) {
  const { ctx, disc, glow } = g;
  const random = sequence(seed + 48);
  function axis(t) {
    return depth * (.94 - t * 1.17 + .09 * sin(t * 5.2));
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 220; i++) {
    const u = random(), v = (random() - random()) * .3;
    const r = depth * random(.03, .26);
    glow(u * w, axis(u) + v * depth, r, v > 0 ? '#39729913' : '#955d8d0f');
  }
  const brightness = ctx.globalAlpha;
  for (let i = 0; i < density * w * 7; i++) {
    const u = random(), v = (random() + random() + random() - 1.5) * .25;
    const y = i % 4 === 0 ? random() * depth : axis(u) + v * depth;
    if (y < 0 || y >= depth) continue;
    const rift = limit(abs(v + .025 * sin(21 * u)) * 28);
    ctx.globalAlpha = brightness * random(.1, .96) * rift * limit((depth - y) / (.14 * depth));
    disc(u * w, y, .22 + random() ** 6 * .79, i % 5 ? '#ceeaff' : '#ffce8e');
  }
  ctx.restore();
}

function waterscape(canvas, options, both) {
  const { w, h, d, height, time, issues, seed } = options;
  const { ctx, wash, rand, line, glow, disc, motion } = studio(canvas, options, 205);
  const edge = Math.round(h * (both ? .50 : .475) * d) / d;
  const sx = w * rand(.49, .61);
  const altitude = -cos(time / 24 * tau);
  const brightWater = !both && altitude < 0;
  const ground = both ? '#0a1726' : brightWater ? '#f3e1cd' : '#0d2033';

  function sky(sunlight) {
    const daylight = limit(.5 + sunlight * 2.7);
    const high = limit(sunlight * 1.8);
    const top = both ? '#091626' : tint('#081628', '#8bbdd3', daylight);
    const low = both ? '#496382' : tint('#33456c', '#ffca8e', daylight);
    ctx.fillStyle = wash(0, edge, top, both ? '#1d3655' : tint('#163459', '#b9d7dc', high), low,
      both ? '#63818a' : tint('#be7f79', '#fff0be', daylight));
    ctx.fillRect(0, 0, w, edge);
    if (sunlight < .16 || both) {
      ctx.save();
      ctx.globalAlpha = both ? 1 : limit(.28 - sunlight * 1.4);
      galaxy({ ctx, disc, glow }, w, edge, seed, both ? 1.55 : .52);
      ctx.restore();
    }
    if (both) {
      // The nth issue always owns the same point, even after new issues appear.
      const lights = sequence(1979);
      for (let i = 0; i < issues; i++) {
        const x = lights(.03, .97) * w, y = lights(.04, .84) * edge;
        glow(x, y, 4, '#ffd48535');
        disc(x, y, lights(.6, 1.24), '#ffe8b2');
      }
      return;
    }

    const r = min(edge * .148, w * .062);
    const sy = edge * (.77 - .36 * abs(sunlight));
    glow(sx, sy, r * 4.8, sunlight > 0 ? '#ffbf77c2' : '#f6d79f42');
    if (sunlight > 0) {
      disc(sx, sy, r, '#fff4ca');
    } else {
      ctx.fillStyle = '#fff1c9';
      ctx.beginPath();
      ctx.arc(sx, sy, r, -.12, Math.PI * 1.32);
      ctx.bezierCurveTo(sx - .87 * r, sy + .17 * r, sx + .59 * r, sy + .87 * r, sx + r, sy - .12 * r);
      ctx.fill();
    }
    const clouds = sequence(seed + 755);
    for (let i = 0; i < 58; i++) {
      const x = clouds(-.12, 1) * w, y = clouds(.14, .9) * edge;
      const width = w * clouds(.025, .14);
      ctx.fillStyle = sunlight > 0 ? '#fff2d561' : '#e5bad120';
      ctx.beginPath();
      ctx.ellipse(x, y, width, clouds(.4, 1.25), -.009, 0, tau);
      ctx.fill();
    }
  }

  // The silhouette is identical in both times of day.
  function islands(day) {
    const random = sequence(seed + 88);
    const layers = both ? 1 : 4;
    for (let k = 0; k < layers; k++) {
      const shift = random(0, tau);
      ctx.beginPath();
      ctx.moveTo(0, edge);
      for (let x = 0; x <= w + 2; x += 2) {
        const u = x / w, m = abs(u - .53);
        const ridge = .52 + .18 * sin(u * 14 + shift) + .105 * sin(u * 32 + k) + .055 * sin(73 * u + shift);
        const mask = both ? .155 * limit((m - .32) * 8) : limit((m - k * .085) * 3.3) * (.78 - .132 * k);
        const y = edge - mask * (ridge * edge + random(0, 5));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, edge);
      ctx.closePath();
      const nightInk = ['#55516c', '#344467', '#203453', '#10243a'];
      const dayInk = ['#d9ac87', '#b48173', '#866569', '#50495a'];
      ctx.fillStyle = both ? '#162d3e' : tint(nightInk[k], dayInk[k], limit(.5 + 2 * day));
      ctx.fill();
    }
  }

  function dome(sunlight) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, edge);
    ctx.clip();
    sky(sunlight);
    islands(sunlight);
    ctx.restore();
  }

  function reflection() {
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = Math.round(edge * d);
    const water = image.getContext('2d');
    water.translate(0, image.height);
    water.scale(1, -1);
    water.drawImage(canvas, 0, 0);
    return image;
  }

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, height);
  if (!both) dome(-altitude);
  const yesterday = !both && reflection();
  dome(altitude);
  const now = reflection();
  const water = both ? now : yesterday;
  ctx.drawImage(water, 0, edge, w, edge);
  if (!both) {
    for (let y = 1; y < edge - 1; y += 1.6) {
      const offset = rand(-1, 1) * (1.6 + 11 * y / edge);
      ctx.drawImage(water, 0, y * d, water.width, 1.2 * d, offset, edge + y, w, 1.2);
    }
    for (let i = 0; i < w * 1.65; i++) {
      const x = rand(0, w), y = edge * (1 + rand() ** 1.45);
      const path = abs(x - sx) < rand(0, .094) * w;
      line(x, y, x + rand(2, 24), y, path ? '#ffe0a4bb' : i % 3 ? '#ecdcc72b' : '#1624421f', rand(.45, 1.45));
    }
  }
  ctx.fillStyle = wash(h * .78, 2 * edge - 2, ground + '00', ground);
  ctx.fillRect(0, h * .78, w, h * .23);

  const bx = w * .34, by = edge + h * .115, size = min(1.7, h / 360, w / 500);
  function skiff(lift) {
    if (both) return;
    ctx.save();
    ctx.translate(bx, by + lift);
    ctx.scale(size, size);
    line(-36, 3, 27, 3, '#fde5b67d');
    line(-22, 6, 16, 6, '#ffdfab77');
    ctx.fillStyle = '#192635';
    ctx.fill(new Path2D('M-26 -5 Q-6 0 25 -6 L17 1 H-19Z'));
    line(-5, -32, -5, -1, '#222c39', 1.2);
    ctx.fillStyle = '#f8dbad';
    ctx.fill(new Path2D('M-3 -31 Q7 -14 18 -8 L-3 -5Z'));
    ctx.fillStyle = '#aa4c32';
    ctx.fill(new Path2D('M-7 -24 Q-8 -14 -18 -8 L-7 -6Z'));
    glow(-12, -5, 7, '#ffab33bc');
    disc(-12, -5, 1.35, '#fff1b4');
    ctx.restore();
  }
  // Sample the other sky in moving horizontal strips. Feather the boundary
  // in two dimensions so the reflection merges back into undisturbed water.
  const reach = min(w * .39, h * .52);
  const patch = document.createElement('canvas');
  patch.width = Math.ceil(2 * reach * d);
  patch.height = Math.ceil(1.06 * reach * d);
  const refraction = patch.getContext('2d');
  refraction.scale(d, d);
  let x, y, last = -1e3;
  return motion({
    tone: brightWater ? 'sand' : 'deep', duration: 2.85, top: edge,
    foreground: () => skiff(0),
    input(u, v, event) {
      if (v < edge || v > h * .93) return false;
      const at = performance.now();
      if (event.type === 'pointermove' && (at - last < 330 || event.pointerType !== 'mouse')) return false;
      last = at;
      x = u;
      y = v;
      return true;
    },
    paint(t) {
      const r = Math.max(.5, reach * Math.min(1, t * 1.12));
      const strength = limit((2.8 - t) * .72) * limit(t * 6);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, edge, w, h - edge);
      ctx.clip();
      refraction.clearRect(0, 0, 2 * reach, reach * 1.06);
      for (let v = max(edge, y - r * .53); v < min(y + r * .53, edge * 2 - 2); v += 1.5) {
        const a = (v - y) / .53;
        const half = Math.sqrt(max(0, r * r - a * a));
        const offset = (sin(t * 9 + v * .9) * 6 + sin(v * 8 - t * 7) * 11) * strength;
        if (half < 1) continue;
        refraction.globalAlpha = limit((h - v) / (h * .22));
        refraction.drawImage(now, (x - half + offset) * d, (v - edge) * d, 2 * half * d, 1.6 * d,
          reach - half, v - y + reach * .53, 2 * half, 1.65);
      }
      refraction.save();
      refraction.globalAlpha = 1;
      refraction.globalCompositeOperation = 'destination-in';
      refraction.scale(1, .53);
      const mask = refraction.createRadialGradient(reach, reach, r * .22, reach, reach, r);
      mask.addColorStop(0, '#fff');
      mask.addColorStop(1, '#fff0');
      refraction.fillStyle = mask;
      refraction.fillRect(0, 0, 2 * reach, 2 * reach);
      refraction.restore();
      ctx.globalAlpha = strength;
      ctx.drawImage(patch, x - reach, y - reach * .53, 2 * reach, reach * 1.06);
      for (let i = 0; i < 4; i++) {
        const width = (t - i * .27) * 130;
        if (width <= 0) continue;
        ctx.globalAlpha = strength * exp(-width / 100) * .88;
        ctx.strokeStyle = i % 2 ? '#628db6' : '#fff1bd';
        ctx.beginPath();
        ctx.ellipse(x, y, width, width * .31, 0, 0, tau);
        ctx.stroke();
      }
      ctx.restore();
      const delay = t - Math.hypot(bx - x, (by - y) * 3) / 130;
      skiff(delay > 0 ? sin(delay * 9) * 5 * exp(-delay * 2.4) : 0);
    },
  });
}

export const yesterday = (canvas, options) => waterscape(canvas, options, false);
export const mirror = (canvas, options) => waterscape(canvas, options, true);
