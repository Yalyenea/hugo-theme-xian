import { studio, tau, limit } from './studio.js';

export function rain(canvas, options) {
  const { w, h, height, d, dark } = options;
  const { ctx, rand, line, wash, stroke, motion } = studio(canvas, options, 591);
  const shore = h * .361;
  const ground = dark ? '#172e32' : '#d5e5dc';
  const mist = dark ? '#8caaa5' : '#e4ebdf';
  ctx.fillStyle = wash(0, shore, dark ? '#233b48' : '#91afb2', mist);
  ctx.fillRect(0, 0, w, shore + 1);
  ctx.fillStyle = wash(shore, h, dark ? '#739198' : '#aec8bd', ground);
  ctx.fillRect(0, shore, w, height - shore);

  // Forest dissolves towards the opening in the middle of the lake.
  for (let k = 0; k < 5; k++) {
    const color = ['#819e98', '#678e85', '#437169', '#235554', '#123d3e'][k];
    for (let i = 0; i < w * .45; i++) {
      const x = rand(0, w);
      const distance = Math.abs(x / w - .435);
      const slope = .25 * (1 + Math.cos(x * .018 + k)) + .35;
      const mass = limit((distance - k * .066) * 5);
      if (mass < .06) continue;
      const base = shore * (1 - (.29 - .044 * k + slope * .21) * mass);
      const size = (h * rand(.04, .24) + 1) * mass * (.45 + k * .15);
      ctx.globalAlpha = .6 + k * .09;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - size * .26, shore);
      for (let j = 0; j <= 12; j++) ctx.lineTo(x - size * (1 - j / 12) * rand(.095, .21), base - size * j / 12);
      for (let j = 12; j >= 0; j--) ctx.lineTo(x + size * (1 - j / 12) * rand(.095, .21), base - size * j / 12);
      ctx.lineTo(x + size * .26, shore);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = wash(0, shore, mist + '00', mist + (k < 3 ? '89' : '26'));
    ctx.fillRect(0, 0, w, shore);
  }
  const horizon = ctx.createLinearGradient(0, 0, w, 0);
  horizon.addColorStop(0, '#102e3f00');
  horizon.addColorStop(.42, mist + 'dd');
  horizon.addColorStop(1, '#102e3f00');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, w, shore);

  for (let y = 0; y < shore * 1.33; y++) {
    ctx.globalAlpha = .77 * (1 - y / (shore * 1.33)) ** 1.6;
    ctx.drawImage(canvas, 0, (shore - y * .74 - 2) * d, canvas.width, 1.5 * d,
      rand(-.5, .5) * (1 + y * .08) - 8, shore + y, w + 16, 1.2);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < w; i++) {
    const x = rand(0, w), y = rand(shore, h);
    line(x, y, x + rand(4, 36), y, i % 3 ? '#ffffff20' : '#17445914', .65);
  }
  // A few rust-coloured leaves give the eye a measure of the lake's scale.
  for (let i = 0; i < 14; i++) {
    const x = rand(.18, .87) * w, y = rand(.53, .88) * h, z = rand(.24, .83);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(z, z * .65);
    ctx.rotate(rand(-.5, .5));
    ctx.fillStyle = i % 3 ? '#bc703b' : '#e8b665';
    ctx.fill(new Path2D('M-10 0 Q-3 -8 10 0 Q-2 5 -10 0'));
    line(-14, 1, 6, 0, '#5e322c', .7);
    ctx.restore();
  }

  const drops = Array.from({ length: Math.round(w / 4) }, () => ({
    x: rand(0, w), y: rand(shore + 6, h * .936), start: rand(.1, 7.5), scale: rand(.4, 1.2),
  }));
  const mistVeil = wash(0, h, mist, mist, mist + '00');
  let burst, elapsed = 0;
  const duration = 10;
  return motion({
    tone: dark ? 'pine' : 'lake', duration,
    enter() { burst = null; elapsed = 0; return true; },
    input(x, y, event, active) {
      if (event.type !== 'pointerdown') return false;
      burst = { x, y: Math.max(shore + 10, y), scale: 2.3, start: active ? elapsed : 0 };
      return !active;
    },
    paint(t, image) {
      elapsed = t;
      const pressure = limit(t / 1.75) * limit((8.4 - t) / 2.45);
      if (pressure > 0) {
        for (let y = shore; y < h * .91; y += 2) {
          const dx = pressure * (Math.sin(y * 1.3 + t * 3) * 19 + Math.sin(t * 6 - y * .3) * 16);
          ctx.globalAlpha = pressure * .77;
          ctx.drawImage(image, 0, y * d, canvas.width, 1.72 * d, dx, y, w, 1.8);
        }
        ctx.globalAlpha = pressure * .28;
        ctx.fillStyle = mistVeil;
        ctx.fillRect(0, 0, w, h);
      }
      function drop({ x, y, start, scale }) {
        const age = t - start;
        if (age < -.45 || age > 2.25) return;
        if (age < 0) {
          const v = y + age * h * 1.85, u = x - age * 93;
          ctx.globalAlpha = .43 * pressure;
          line(u, v, u + 3, v - 23, '#fff', .78);
          return;
        }
        const r = scale * (1 + 38 * age);
        const sy = .115 + .15 * (y / h);
        for (let j = 0; j < 2; j++) {
          const size = r - j * 7;
          if (size <= 0) continue;
          ctx.globalAlpha = .82 * (1 - age / 2.25) ** 2;
          const path = new Path2D();
          path.ellipse(x, y, size, size * sy, 0, 0, tau);
          stroke(path, '#174e59a8', 1.2);
          ctx.translate(0, -1);
          stroke(path, '#f4ffff', .8);
          ctx.translate(0, 1);
        }
      }
      drops.forEach(drop);
      if (burst) drop(burst);
    },
  });
}
