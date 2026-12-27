import { studio, limit, tau } from './studio.js';
import { moonPath } from './moon.js';

export function strings(canvas, options) {
  const { w, h, height, time, takePluck } = options;
  const { ctx, rand, wash, glow, disc, line, stroke, capture } = studio(canvas, options, 142);
  const sea = h * .447;
  const lunar = w * rand(.38, .62), radius = Math.min(.047 * w, .082 * h);
  const lift = h * (.208 + Math.cos(time * tau / 24) * .036);
  const deep = '#061925';
  ctx.fillStyle = wash(0, sea, '#071722', '#0a3348', '#316275', '#94aeb2');
  ctx.fillRect(0, 0, w, sea + 1);
  for (let i = 0; i < w / 7; i++) {
    disc(rand(0, w), rand(.015, .37) * h, rand(.2, .8), '#fff9dd85');
  }
  const { path: moon, light } = moonPath(lunar, lift, radius);
  ctx.globalAlpha = .25 + .75 * light;
  glow(lunar, lift, 4 * radius, '#aee0ed70');
  glow(lunar, lift, radius * 1.53, '#ffdba69c');
  ctx.globalAlpha = 1;
  disc(lunar, lift, radius, '#193946');
  ctx.fillStyle = '#fff7db';
  ctx.fill(moon);
  for (let k = 0; k < 3; k++) {
    const path = new Path2D();
    path.moveTo(0, sea);
    for (let x = 0; x <= w + 2; x += 2) {
      const u = x / w;
      const crest = .43 + .21 * Math.cos(21 * u + k) + .19 * Math.sin(8 * u + k * 2);
      const visible = limit(Math.abs(u - .51) * 3.9 - .5 - .32 * k);
      path.lineTo(x, sea - visible * ((.24 - k * .054) * h * crest + rand(0, 2)));
    }
    path.lineTo(w, sea);
    ctx.fillStyle = ['#486976', '#163d50', '#072335'][k];
    ctx.fill(path);
  }
  ctx.fillStyle = wash(sea, h, '#2d6673', '#134156', '#092839', deep);
  ctx.fillRect(0, sea, w, height - sea);
  const threads = [];
  for (let i = 0; i < 14; i++) {
    const v = i / 14;
    const y = sea + h * (.016 + v ** 1.48 * .52);
    const half = w * (.13 + .37 * v);
    const x = lunar + rand(-.035, .035) * w;
    const left = Math.max(0, x - half * rand(.8, 1.48)), right = Math.min(w, x + half * rand(.72, 1.46));
    const shine = ctx.createLinearGradient(left, 0, right, 0);
    shine.addColorStop(0, '#77bdc000');
    shine.addColorStop(.33, '#a2e5e9a8');
    shine.addColorStop(.5, '#fff6c5');
    shine.addColorStop(.68, '#8fd4dbba');
    shine.addColorStop(1, '#92d1d900');
    threads.push({ left, right, y, shine, v });
  }
  for (let i = 0; i < w * 2; i++) {
    const v = rand() ** 1.5, x = rand(0, w), y = sea + v * h * .54;
    const lit = Math.abs(x - lunar) < rand(.02, .18) * w * (.3 + v);
    ctx.globalAlpha = (1 - v) * rand(.08, lit ? .32 + light * .54 : .24);
    line(x, y, x + rand(.8, lit ? 17 : 36), y, lit ? '#fff0bd' : '#8dd1dc', rand(.35, 1.55));
  }
  ctx.globalAlpha = 1;
  const restore = capture(sea);
  let frame, impulse, finger;

  function draw(t) {
    restore();
    threads.forEach(({ left, right, y, shine, v }, i) => {
      const path = new Path2D();
      const distance = impulse ? Math.abs(i - impulse.index) : 0;
      const age = t - distance * .061;
      const amplitude = !impulse || age < 0 ? 0 : impulse.strength * Math.exp(-distance * .5)
        * (finger ? (distance ? 0 : 1) : Math.cos(age * (17 - v * 7)) * Math.exp(-2.25 * age));
      const segments = amplitude ? 126 : 2;
      for (let j = 0; j <= segments; j++) {
        const u = j / segments, x = left + u * (right - left);
        const bend = amplitude === 0 ? 0 : amplitude * Math.sin(Math.PI * u) * (
          .54 * Math.cos(4.6 * (u - .5)) + .46 * Math.cos((x - impulse.x) * .033 - age * 6));
        path.lineTo(x, y + bend);
      }
      ctx.globalAlpha = .95 - v * .5;
      stroke(path, shine, (1.2 - v * .4) + Math.abs(amplitude) * .037);
    });
    ctx.globalAlpha = 1;
  }
  draw(0);

  function tick(now) {
    const t = Math.max(0, (now - impulse.at) / 1000);
    if (t > 3.3) return stop();
    draw(t);
    frame = requestAnimationFrame(tick);
  }
  function release() {
    finger = null;
    impulse.at = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function stop(freeze = false) {
    if (!impulse) return;
    cancelAnimationFrame(frame);
    frame = 0;
    impulse = finger = null;
    if (!freeze) draw(0);
  }
  function disturb(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    if (event.type === 'pointerdown' && y >= sea && y <= h) {
      stop();
      const offsets = threads.map(s => Math.abs(s.y - y));
      const index = offsets.indexOf(Math.min(...offsets));
      impulse = { index, x, strength: 13 };
      finger = { id: event.pointerId, x, y };
      canvas.setPointerCapture(event.pointerId);
      draw(0);
    } else if (finger?.id === event.pointerId) {
      if (event.type === 'pointermove') {
        const shift = event.pointerType === 'touch' ? x - finger.x : y - finger.y;
        impulse.strength = 29 * Math.tanh(shift / 29);
        draw(0);
      } else {
        release();
      }
    }
  }
  return {
    tone: 'deep', drag: true, disturb, stop,
    enter() {
      const pull = takePluck();
      if (pull) {
        impulse = { index: 7, x: lunar, strength: Math.max(8, Math.min(27, Math.abs(pull))) };
        release();
      }
    },
  };
}
