import { studio, tau, limit } from './studio.js';

export function snow(canvas, options) {
  const { w, h, height, dark, time } = options;
  const { ctx, rand, wash, disc, glow, stroke, line, motion } = studio(canvas, options, 807);
  const s = Math.min(h / 500, w / 680, 1.5);
  const sunX = w * (.685 + .055 * Math.sin(time * tau / 24));
  const sunY = h * .299;
  const frost = dark ? '#273650' : '#edf4f6';
  const white = dark ? '#b2cdef' : '#fffef7';
  const bark = dark ? '#141e39' : '#303e60';
  ctx.fillStyle = wash(0, h * .53, ...(dark ? ['#162446', '#374d7a', '#97afce'] : ['#76a9c3', '#f7d5ba', '#ffe6cf']));
  ctx.fillRect(0, 0, w, height);
  glow(sunX, sunY, h * .26, dark ? '#c4ecff79' : '#ffdf8599');
  disc(sunX, sunY, Math.min(w * .06, h * .066), dark ? '#fffcde' : '#ff865c');

  for (const [j, tint] of (dark ? ['#7086a4','#4b6286','#334c76'] : ['#a0b1ca','#798fb6','#516d98']).entries()) {
    const ridge = new Path2D();
    const phase = rand(0, tau);
    ridge.moveTo(0, h);
    for (let x = 0; x <= w + 2; x += 2) {
      const u = x / w;
      const y = h * (.365 + .057 * j + .053 * Math.sin(8 * u + phase) + .026 * Math.cos(24 * u + j)
        + .012 * Math.sin(67 * u + phase)) - rand(0, 5);
      ridge.lineTo(x, y);
      if (j === 2) {
        const top = y - rand(0, 12);
        const fir = new Path2D();
        fir.moveTo(x, top);
        fir.lineTo(x + 2, y + 1);
        fir.lineTo(x - 2, y + 1);
        ctx.fillStyle = tint;
        ctx.fill(fir);
      }
    }
    ridge.lineTo(w, h);
    ctx.fillStyle = tint;
    ctx.fill(ridge);
    ctx.save();
    ctx.clip(ridge);
    for (let i = 0; i < w * .6; i++) {
      const x = rand(0, w), y = rand(.31, .53) * h;
      line(x, y, x - 13 * s, y + 16 * s, '#e3eefb50', .8);
    }
    ctx.restore();
  }

  const field = u => h * (.506 + .018 * Math.sin(u * 9) + .014 * Math.cos(u * 16));
  const bank = new Path2D();
  bank.moveTo(0, height);
  for (let x = 0; x <= w; x++) bank.lineTo(x, field(x / w));
  bank.lineTo(w, height);
  ctx.fillStyle = wash(h * .48, h, dark ? '#91b1dc' : '#fff6de', dark ? '#405879' : '#e2eaf4', frost);
  ctx.fill(bank);
  for (let i = 0; i < w * 2; i++) {
    const x = rand(0, w), y = field(x / w) + rand(0, h * .43);
    const length = rand(.01, .075) * w;
    const furrow = new Path2D();
    furrow.moveTo(x, y);
    furrow.quadraticCurveTo(x + length * .5, y + 2, x + length, y + 1.6 * Math.cos(y));
    stroke(furrow, i % 3 ? '#ffffff55' : '#52588621', rand(.3, .9));
  }

  // Each split keeps the growing tip thinner than the snow on the large limbs.
  const twigs = [];
  function limb(x, y, direction, length, weight, level) {
    const bend = rand(-.2, .2);
    const x1 = x + Math.sin(direction) * length * .56, y1 = y - Math.cos(direction) * length * .56;
    const x2 = x1 + Math.sin(direction + bend) * length * .44, y2 = y1 - Math.cos(direction + bend) * length * .44;
    const path = new Path2D();
    path.moveTo(x, y);
    path.lineTo(x1, y1);
    path.lineTo(x2, y2);
    stroke(path, bark, weight);
    if (level > 1 && Math.abs(direction) > .32) {
      ctx.save();
      ctx.translate(-weight * .13, -weight * .59);
      stroke(path, white, weight * .66);
      ctx.restore();
      twigs.push([x1, y1]);
    }
    if (level === 0) return;
    limb(x2, y2, direction * .87 + rand(-.22, .22), length * rand(.69, .84), weight * .68, level - 1);
    const side = rand() > .5 ? 1 : -1;
    limb(x1, y1, direction + rand(.4, .99) * side, length * rand(.52, .88), weight * .56, level - 1);
    if (level > 3) limb(x2, y2, direction - .76 * side, length * .69, weight * .57, level - 2);
  }

  ctx.save();
  ctx.lineCap = 'round';
  for (const [u, size] of [[.08, .37], [.28, .47], [.91, .29], [.975, .43], [.175, 1]]) {
    const x = w * u, y = field(u) + size * .19 * h;
    const scale = size * Math.min(h / 475, w / 640 + .16);
    const cast = new Path2D();
    cast.moveTo(x - 7 * scale, y);
    cast.lineTo(x + 7 * scale, y);
    cast.lineTo(x + (x - sunX) * scale * 1.8, y + h * .33 * scale);
    cast.closePath();
    ctx.fillStyle = dark ? '#1b264393' : '#526da77c';
    ctx.fill(cast);
    for (let j = 0; j < 6; j++) {
      const dx = (x - sunX) * scale;
      line(x, y, x + dx * rand(.6, 1.9), y + h * rand(.09, .29) * scale, '#445f912e', 4 * scale);
    }
    limb(x, y, rand(-.17, .15), scale * 67, scale * 10, size === 1 ? 7 : 5);
    line(x - 10 * scale, y + 1, x + 12 * scale, y - 1, white, 2.3 * scale);
  }
  ctx.restore();

  // Alternating prints converge at the pass. Their owner has already left.
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) ** 2.2;
    const x = w * (.54 + .17 * t + .09 * Math.sin(t * 5)) + (i % 2 ? 1 : -1) * t * 6 * s;
    const y = h * (.508 + .498 * t);
    const size = .4 + t * 4.9 * s;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * .56, -.4 + .54 * Math.cos(t * 5), 0, tau);
    ctx.fillStyle = dark ? '#17274c' : '#6a7ea6';
    ctx.fill();
    line(x - size, y + size * .45, x + size, y + size * .45, white, .9);
  }
  let origin, direction;
  function start(x) {
    origin = twigs.reduce((a, b) => Math.abs(a[0] - x) < Math.abs(b[0] - x) ? a : b);
    direction = x > w * .6 ? -1 : 1;
    return true;
  }
  const dust = Array.from({ length: 165 }, () => [rand(-1, 1), rand(0, 1), rand(0, 1)]);
  return motion({
    tone: dark ? 'midnight' : 'frost', duration: 4.6,
    enter: () => start(.19 * w),
    input: (x, y, event) => event.type === 'pointerdown' && start(x),
    paint(t) {
      for (const [u, v, z] of dust) {
        const age = t - v * .9;
        if (age < 0) continue;
        const x = origin[0] + s * (u * (9 + age * 15) + direction * (21 + 38 * z) * age);
        const y = origin[1] + s * (22 + 14 * z) * age ** 1.8;
        ctx.globalAlpha = limit(age * 5) * limit((.72 * h - y) / 45);
        disc(x, y, .6 + z, white);
      }
      for (const [u, v, z] of dust) {
        const x = v * w + direction * t * (20 + 16 * u), y = h * (.58 + z * .24);
        ctx.globalAlpha = limit(t * 1.3) * limit(4.3 - t) * .7;
        line(x, y, x + 22 * s, y + Math.cos(u * 12 + t) * 1.6, '#ffffff9a', .55);
      }
    },
  });
}
