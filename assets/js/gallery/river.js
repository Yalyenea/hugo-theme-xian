import { sequence } from './sequence.js';
import { moonPath } from './moon.js';

export function river(canvas, options) {
  const ctx = canvas.getContext('2d');
  const stillWater = document.createElement('canvas');
  const { PI, sin, exp, abs, min, max, hypot } = Math;
  const tau = 2 * PI;
  const clamp = x => min(1, max(0, x));
  const waves = [];
  let frame;

  function line(x, y, x2, y2, color, width, opacity) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.globalAlpha = opacity;
    ctx.stroke();
  }

  function drawSky({ w, h, height, sun, night, dark, hour, seed, paper }) {
    ctx.save();
    const { x, y, radius } = sun;
    const random = sequence(seed + 1);
    const dawn = hour >= 5 && hour < 8;
    const dusk = hour >= 16 && hour < 19;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    const colors = night ? ['#a6a6cc', '#f4cec1', '#fff9e0', '#f8db9b']
      : dawn ? ['#c6d4e4', '#f9c5ad', '#ffdc86', '#ee907d']
      : dusk ? ['#fcf4ef', '#ffe3c9', '#ffc064', '#de6e60']
      : ['#c0dce6', '#ffe9cb', '#ffe3a1', '#eca24b'];
    sky.addColorStop(0, paper);
    sky.addColorStop(.25, dark ? (night ? '#26243f' : '#424563') : colors[0]);
    sky.addColorStop(.68, dark ? (night ? '#4b4768' : '#846c84') : colors[1]);
    sky.addColorStop(1, dark ? '#212337' : night ? '#ebeaf1' : '#e6efef');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, height);

    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3);
    glow.addColorStop(0, night ? '#ffe9bd42' : '#ffcb815c');
    glow.addColorStop(1, '#ffcb8100');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    if (night) {
      for (let i = 0; i < w / 7; i++) {
        const u = random() * w, v = random(.09, .56) * h;
        if (hypot(u - x, v - y) < radius * 1.15) continue;
        ctx.beginPath();
        ctx.arc(u, v, random(.4, 1.15), 0, tau);
        ctx.fillStyle = '#fff9e6';
        ctx.globalAlpha = random(.2, .9);
        ctx.fill();
        if (i % 18 === 0) {
          line(u - 3, v, u + 3, v, '#ffd88d', .7, .85);
          line(u, v - 4, u, v + 4, '#ffd88d', .7, .85);
        }
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const u = random(-.05, 1) * w, v = random(.2, .44) * h, length = random(.03, .13) * w;
        for (let j = 0; j < 4; j++) {
          line(u + random(0, .4) * length, v + j * 2.5, u + random(.65, 1) * length, v + j * 2.5,
            '#da9174', .75, random(.14, .32));
        }
      }
    }

    const disk = ctx.createLinearGradient(0, y - radius, 0, y + radius);
    disk.addColorStop(0, colors[2]);
    disk.addColorStop(1, colors[3]);
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = disk;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    if (night) {
      ctx.fillStyle = dark ? '#413e5e' : '#928fab';
      ctx.fill();
      const moon = moonPath(x, y, radius);
      sun.light = moon.light;
      ctx.clip(moon.path);
      ctx.fillStyle = disk;
    } else ctx.clip();
    const step = w < 700 ? 2.6 : 3.3;
    for (let v = -radius; v < radius; v += step) {
      const band = (v + radius) / (radius * 2);
      ctx.fillRect(x - radius, y + v, radius * 2, step * (1 - .66 * band ** 2));
    }
    ctx.restore();

    const flock = x + (x > w / 2 ? -1 : 1) * min(w * .2, h * .5);
    const bird = new Path2D('M-10 -3 Q-4 -3 0 1 Q3 -5 10 -6 Q3 -3.8 0 3.3 Q-4 -1.8 -10 -3');
    for (const [dx, dy, size] of [[0, 0, 1], [-23, 16, .68], [29, 5, .77], [-52, 10, .5], [44, -9, .45]]) {
      const scale = w < 700 ? .61 : 1;
      ctx.save();
      ctx.translate(flock + dx * scale, h * .275 + dy * scale);
      ctx.rotate(random(-.32, .3));
      ctx.scale(scale * size, scale * size);
      ctx.globalAlpha = night ? .6 : .88;
      ctx.fillStyle = dark ? '#d2dae8' : '#28465d';
      ctx.fill(bird);
      ctx.restore();
    }
    ctx.restore();
  }

  function noise(random) {
    const harmonics = Array.from({ length: 7 }, (_, i) => ({
      frequency: tau * random(2.8, 4.6) * 2 ** i,
      phase: random(0, tau),
      amplitude: .58 ** i,
    }));
    return u => harmonics.reduce((sum, a) => sum + sin(a.frequency * u + a.phase) * a.amplitude, 0);
  }

  function drawRidges({ w, h, horizon, seed, dark, night, hour }) {
    const random = sequence(seed);
    const colors = dark ? [
      ['#625372', '#d497a8'], ['#494867', '#b99dd6'], ['#393952', '#9f9ace'],
      ['#2b344c', '#74a1b2'], ['#242d43', '#80b5b3'],
    ] : night ? [
      ['#eccdc7', '#be8191'], ['#c8bcd5', '#936b95'], ['#a1a5c1', '#666a96'],
      ['#849bbb', '#375c84'], ['#6592a2', '#224d62'],
    ] : [
      ['#ffe0c4', '#df9157'], ['#f2cec3', '#c5727b'], ['#d2c6d1', '#926f9d'],
      ['#adc3c6', '#517c94'], ['#85b0b1', '#166678'],
    ];
    // A valley between the foreground slopes opens onto the water.
    const profiles = [
      [.43, .51, .418, .485, .53, .498, .42, .436, .33, .365, .43],
      [.45, .36, .392, .45, .477, .58, .535, .53, .482, .407, .34],
      [.342, .406, .515, .502, .545, .62, .592, .546, .558, .442, .392],
      [.446, .498, .52, .598, .59, .67, .74, .59, .519, .47, .507],
      [.452, .516, .555, .604, .694, .75, .71, .693, .604, .575, .494],
    ];
    const samples = Math.ceil(w / 1.65);
    profiles.forEach((profile, k) => {
      const [fill, edge] = colors[k];
      const ridge = noise(random), contour = noise(random);
      const heights = profile.map((v, j) => v + random(-.058, .058) * (j === 5 ? .35 : 1));
      const points = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples, j = min(9, Math.floor(u * 10)), t = u * 10 - j;
        const a = (heights[j + 1] - heights[max(0, j - 1)]) / 2;
        const b = (heights[min(10, j + 2)] - heights[j]) / 2;
        const base = heights[j] + (heights[j + 1] - heights[j]) * t * t * (3 - 2 * t)
          + t * (1 - t) * (a * (1 - t) - b * t);
        const detail = ridge(u * (1 - k * .09)) * (.019 - k * .0015);
        const y = (base + detail) * h;
        const curve = (contour(u * .57) * .017 - detail) * h * clamp((horizon - y) / (h * .17));
        points.push({ x: u * w, y, curve });
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, horizon);
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.lineTo(w, horizon);
      ctx.closePath();
      ctx.clip();
      const fog = ctx.createLinearGradient(0, h * .3, 0, horizon);
      fog.addColorStop(0, fill);
      fog.addColorStop(!night && hour < 8 ? .52 : .8, fill);
      fog.addColorStop(1, dark ? '#434464' : night ? '#e2dce1' : '#f5dfd3');
      ctx.globalAlpha = 1;
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, w, h);
      const rows = Math.ceil(h * (w < 700 ? .106 : .119));
      for (let n = 0; n <= rows; n++) {
        const v = n / rows, offset = sin(v * PI) * .55;
        ctx.beginPath();
        for (const p of points) ctx.lineTo(p.x, p.y + (horizon - p.y) * v + p.curve * offset);
        ctx.strokeStyle = edge;
        ctx.lineWidth = n === 0 ? 1.28 : .74;
        ctx.globalAlpha = n === 0 ? .88 : (.75 - .68 * v) * (dark ? .78 : 1);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  function drawWater({ w, h, height, d, horizon, seed, sun, dark, night }) {
    const random = sequence(seed + 2);
    const depth = h - horizon;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, depth);
    ctx.clip();
    for (let y = 0; y < depth; y += .76) {
      const v = y / depth;
      ctx.globalAlpha = .38 * (1 - v) ** 2;
      ctx.drawImage(canvas, 0, (horizon - y * .89 - 2) * d, w * d, 1.6 * d,
        random(-1, 1) * (1 + v * 24), horizon + y, w, 1.1);
    }
    for (let i = 0; i < w * 1.85; i++) {
      const v = random() ** 1.45, y = horizon + depth * v, x = random(0, w);
      const lit = abs(x - sun.x) < sun.radius * (.54 + v * 1.3) * random();
      const color = lit ? (night ? '#ffda95' : '#ef8839') : random() > .56 ? '#28465d' : '#fff';
      line(x, y, x + random(2, 19) * (1 + .38 * v), y, color, random(.4, 1.28),
        (lit ? .3 + .65 * sun.light : .33) * random() * (1 - v * v));
    }
    for (let i = 0; i < 110; i++) {
      const v = random(0, .94), x = sun.x + (random() + random() - 1) * sun.radius * (.4 + v * .66);
      const y = horizon + v * depth;
      line(x - 3, y, x + random(1, 12), y, night || dark ? '#fce2a6' : i % 2 ? '#ffad4e' : '#fffced',
        random(.75, 2.1), (.99 - v) * .88);
    }
    ctx.restore();
    ctx.save();
    for (let i = 0; i < w / 6; i++) {
      const x = random(0, w), y = random(.94 * h, height);
      const distance = Math.abs(2 * x / w - 1);
      line(x, y, x + random(8, 55), y, dark ? '#a5b5de' : '#447188', .8, .085 * distance ** 3);
    }
    ctx.restore();
  }

  const redSail = new Path2D('M-5 -40 Q-9 -22 -20 -9 L-5 -6Z');
  const whiteSail = new Path2D('M0 -35 Q6 -17 17 -7 L0 -5Z');
  const hull = new Path2D('M-26 -4 Q-3 -1 26 -5 L18 1 H-20Z');

  function drawBoat({ boat, dark }, rise, tilt) {
    const { x, y, scale } = boat;
    const ink = dark ? '#d5d8e8' : '#364462';
    ctx.save();
    ctx.translate(x, y + rise);
    ctx.scale(scale, scale);
    line(-42, 3, 37, 3, ink, .75, .4);
    line(-30, 6, 19, 6, ink, 1, .35);
    for (let i = 0; i < 19; i++) {
      const dx = 7 * sin(i * 7.6 + rise * .48) - i * tilt;
      line(dx - 7, 9 + i * 1.8, dx + 5, 9 + i * 1.8, ink, .9, (19 - i) * .022);
    }
    ctx.rotate(tilt);
    line(-2, -42, -2, 1, ink, 1, 1);
    line(-2, -40, 22, -1, ink, .7, .8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = dark ? '#b0a5c9' : '#b45b63';
    ctx.fill(redSail);
    ctx.fillStyle = '#fff4d8';
    ctx.fill(whiteSail);
    ctx.strokeStyle = ink;
    ctx.lineWidth = .65;
    ctx.stroke(whiteSail);
    ctx.fillStyle = ink;
    ctx.fill(hull);
    ctx.restore();
  }

  // Project circular ripples onto the river. The bow and stern sample the same
  // travelling wave, with a short delay to soften the boat's response.
  const perspective = .24;
  const speed = 115;
  const lifetime = 2.8;

  function waterLevel(x, y, now) {
    let level = 0;
    for (const wave of waves) {
      const distance = hypot(x - wave.x, (y - wave.y) / perspective);
      const t = (now - wave.start) / 1000 - distance / speed;
      if (t <= 0) continue;
      level += wave.strength * sin(t * 8) * exp(-2.05 * t - distance / 88);
    }
    return level;
  }

  function animate(now) {
    frame = 0;
    while (waves.length && now - waves[0].start > lifetime * 1000) waves.shift();
    const { boat, horizon, w, h, d, dark } = scene;
    ctx.resetTransform();
    ctx.drawImage(stillWater, 0, top);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, h - horizon);
    ctx.clip();
    for (const wave of waves) {
      const age = (now - wave.start) / 1000;
      for (let crest = 0; crest < 3; crest++) {
        const radius = speed * (age - crest * .36);
        if (radius <= 0) break;
        const fade = min(1, radius / 12) * exp(-age * 1.55) * wave.strength / 10;
        ctx.globalAlpha = fade * .65;
        ctx.strokeStyle = dark ? '#111527' : '#416982';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(wave.x, wave.y + 1.6, radius, radius * perspective, 0, 0, tau);
        ctx.stroke();
        ctx.globalAlpha = min(1, fade);
        ctx.strokeStyle = '#fff9df';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(wave.x, wave.y, radius, radius * perspective, 0, 0, tau);
        ctx.stroke();
      }
    }
    ctx.restore();

    const half = 15 * boat.scale;
    const sample = x => .6 * waterLevel(x, boat.y, now) + .4 * waterLevel(x, boat.y, now - 90);
    const left = sample(boat.x - half), right = sample(boat.x + half);
    const lift = (left + right + 2 * sample(boat.x)) / 4;
    const tilt = .09 * Math.tanh((right - left) / (half * .3));
    drawBoat(scene, lift, tilt);
    if (waves.length) frame = requestAnimationFrame(animate);
  }

  function disturb(event) {
    const moving = event.type === 'pointermove';
    if (moving && event.pointerType !== 'mouse') return;
    const bounds = canvas.getBoundingClientRect();
    const { boat, horizon, h } = scene;
    const x = event.clientX - bounds.left;
    let y = event.clientY - bounds.top;
    if (y < horizon || y > h * .98) return;
    const atBoat = abs(x - boat.x) < 27 * boat.scale && y > boat.y - 43 * boat.scale && y < boat.y + 6 * boat.scale;
    if (atBoat) y = boat.y;
    const start = performance.now(), last = waves.at(-1);
    if (moving && last && (start - last.start < 155 || hypot(x - last.x, y - last.y) < 15)) return;
    const strength = (moving ? 7 : 10) * min(1.1, .5 + boat.scale / 2);
    waves.push({ x, y, start, strength });
    if (waves.length > 10) waves.shift();
    if (!frame) frame = requestAnimationFrame(animate);
  }

  const { w, h, d, seed, hour, night } = options;
  const random = sequence(seed + 3);
  const horizon = .692 * h;
  const sun = {
    light: 1,
    x: w * random(.405, .595),
    y: h * (random(.315, .366) - (night ? .057 : hour >= 8 && hour < 16 ? .097 : 0)),
    radius: min(w * .076, h * .126),
  };
  const boat = {
    x: w * (sun.x > w / 2 ? random(.29, .41) : random(.59, .71)),
    y: h * random(.802, .827),
    scale: min(1.41, h / 455, w / 650 + .1),
  };
  const scene = { ...options, sun, horizon, boat };
  drawSky(scene);
  drawRidges(scene);
  drawWater(scene);

  // Copy just the river and the mast's clearance. Ripples never repaint the sky or ridges.
  const top = Math.floor(min(horizon, boat.y - 60 * boat.scale) * d);
  stillWater.width = canvas.width;
  stillWater.height = Math.ceil(h * d) - top;
  stillWater.getContext('2d').drawImage(canvas, 0, -top);
  drawBoat(scene, 0, 0);

  function stop(freeze = false) {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    waves.length = 0;
    if (!freeze) animate(performance.now());
  }

  return { disturb, stop };
}
