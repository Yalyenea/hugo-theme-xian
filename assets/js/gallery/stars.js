import { sequence } from './sequence.js';

const tau = 2 * Math.PI;

export function stars(canvas, { w, h, height, d, month, time }) {
  const ctx = canvas.getContext('2d');
  const rand = sequence(109);
  const orbit = tau * (month - 1 + (new Date().getDate() - 1) / 31) / 12;
  const px = w * (.35 + .058 * Math.cos(orbit)), py = h * (.35 + .052 * Math.sin(orbit));
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#141735');
  sky.addColorStop(.38, '#222a53');
  sky.addColorStop(.62, '#385785');
  sky.addColorStop(.83, '#f4ae92');
  sky.addColorStop(1, '#ffdcac');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  function glow(x, y, radius, tint) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
    halo.addColorStop(0, tint);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  function light(x, y, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, tau);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'lighter';
  glow(w * .13, h * .76, h * .51, '#d769673a');
  for (let i = 0; i < w * .8; i++) {
    const x = rand(0, w), y = rand(0, h * .75);
    ctx.globalAlpha = rand(.12, .65);
    light(x, y, rand(.25, 1.05), '#d9f4ff');
  }

  const palette = ['#9eceff', '#85ede8', '#f1bddf', '#ffce8a', '#a8adff', '#f9f4e7'];
  const limit = Math.hypot(w - px, Math.max(py, h - py));
  ctx.lineCap = 'round';
  for (let r = 9; r < limit; r += rand(.8, 3)) {
    const intensity = Math.min(1, r / (h * .19));
    const color = palette[Math.floor(rand(0, palette.length))];
    const a = rand(0, tau) + orbit + tau * time / 24, sweep = rand(.48, 2.5);
    const weight = rand(.35, 1.2);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    for (let j = 0; j < 3; j++) {
      const end = a + j * tau / 3;
      const x = px + r * Math.cos(end), y = py + r * Math.sin(end);
      ctx.globalAlpha = rand(.1, .46) * intensity;
      ctx.beginPath();
      ctx.arc(px, py, r, end - sweep, end);
      ctx.stroke();
      if (x < 0 || x > w || y < 0 || y > h) continue;
      ctx.globalAlpha = .72 * intensity;
      light(x, y, weight, color);
      if (weight > 1) glow(x, y, 5, color + '77');
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  const hill = w * rand(.683, .76);
  function ridge(base, rise, color, trees) {
    const phase = rand(0, tau);
    const points = [];
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= w + 2; x += 2) {
      const t = (x - hill) / w;
      const summit = Math.exp(-45 * t * t);
      const jagged = Math.sin(24 * t + phase) * .026 + Math.sin(63 * t) * .012
        + Math.sin(122 * t + phase) * .006 + rand(-.004, .004);
      const y = h * (base - rise * summit + jagged);
      ctx.lineTo(x, y);
      points.push([x, y]);
    }
    ctx.lineTo(w, height);
    ctx.fillStyle = color;
    ctx.fill();
    if (!trees) return;
    for (const [x, y] of points) {
      const size = trees * rand(.12, 1);
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x - size * .2, y + 2);
      ctx.lineTo(x + size * .18, y + 2);
      ctx.fill();
    }
  }
  ridge(.731, .072, '#505176', 0);
  ridge(.778, .103, '#353e62', 9);
  ridge(.838, .14, '#1b253e', 27);
  ridge(.944, .165, '#19233c', 46);
  ridge(1.016, .085, '#111a30', 12);

  // Only a deliberate tap sends a meteor across the sky.
  let frame, skyCopy;
  function stop(freeze = false) {
    if (!frame) return;
    cancelAnimationFrame(frame);
    if (!freeze) ctx.drawImage(skyCopy, 0, 0, w, skyCopy.height / d);
    frame = 0;
  }

  function disturb(event) {
    if (event.type !== 'pointerdown') return;
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    if (y > h * .59) return;
    stop();
    if (!skyCopy) {
      skyCopy = document.createElement('canvas');
      skyCopy.width = canvas.width;
      skyCopy.height = Math.ceil(h * .63 * d);
      skyCopy.getContext('2d').drawImage(canvas, 0, 0);
    }
    const start = performance.now();
    const length = Math.min(w * .4, h * .85);
    function shoot(time) {
      const t = (time - start) / 1050;
      if (t >= 1) return stop();
      const u = x + (.45 - t) * length, v = y - (.45 - t) * length * .38;
      ctx.drawImage(skyCopy, 0, 0, w, skyCopy.height / d);
      ctx.save();
      ctx.globalAlpha = Math.sin(t * Math.PI) * Math.max(0, Math.min(1, (h * .59 - v) / 24));
      const tail = ctx.createLinearGradient(u, v, u + length * .48, v - length * .18);
      tail.addColorStop(0, '#fffae9');
      tail.addColorStop(1, 'transparent');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(u, v);
      ctx.lineTo(u + length * .48, v - length * .18);
      ctx.stroke();
      glow(u, v, 11, '#fffacc');
      ctx.restore();
      frame = requestAnimationFrame(shoot);
    }
    frame = requestAnimationFrame(shoot);
  }
  return { disturb, stop };
}
