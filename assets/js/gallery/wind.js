import { studio, tau, limit } from './studio.js';

const leaf = new Path2D('M0 0 Q8 -5 19 0 Q8 4 0 0');
const petal = new Path2D('M0 0 Q-4 -8 0 -8 Q4 -7 0 0');
const seasons = [
  // sky, horizon, near bank, foreground, light vegetation, dark vegetation
  ['#8ebabf', '#f9e8d8', '#82b8ac', '#e1eee2', '#ffbcae', '#834b51'],
  ['#5aa5ae', '#fff1c9', '#4b9e94', '#e3ead5', '#c6d66b', '#316853'],
  ['#66b7ce', '#f8f2bf', '#5aa572', '#e7ebc7', '#aeca54', '#124d43'],
  ['#9bb2b0', '#ffebc6', '#cd8845', '#faedcf', '#ffca69', '#8b4427'],
  ['#788eac', '#fedbb8', '#95abcb', '#e7f0f8', '#fffefa', '#58658a'],
];

export function wind(canvas, options) {
  const { w, h, height, month, dark } = options;
  const { ctx, rand, disc, glow, wash, stroke, line, motion } = studio(canvas, options, 541);
  const season = month < 3 || month === 12 ? 4 : month < 5 ? 0 : month < 7 ? 1 : month < 9 ? 2 : 3;
  const spring = season === 0, reeds = season === 1, summer = season === 2;
  const autumn = season === 3, winter = season === 4;
  const [sky, horizon, grass, ground, bright, shade] = seasons[season];
  const scale = Math.min(1.5, w / 470, h / 405);
  const pale = dark ? '#1e3437' : ground;
  const y0 = .44 * h;
  ctx.fillStyle = wash(0, y0, dark ? '#24344c' : sky, dark ? '#b2a4a4' : horizon);
  ctx.fillRect(0, 0, w, height);
  const sun = w * (summer ? .41 : .686);
  const y = h * (winter ? .204 : .194);
  glow(sun, y, h * .34, '#fff6c5ac');
  disc(sun, y, Math.min(.039 * w, .065 * h), '#fff9db');
  for (let i = 0; i < 3; i++) {
    const ridge = new Path2D();
    ridge.moveTo(0, y0 + 2);
    for (let u = 0; u < w + 3; u += 2) {
      const v = u / w;
      const slope = Math.cos(5 * v + i) * .059 + Math.sin(13 * v + i * 2) * .03;
      ridge.lineTo(u, Math.min(y0, h * (.31 + .04 * i + slope) - rand(0, 1 + i * 2)));
    }
    ridge.lineTo(w, y0 + 2);
    ctx.fillStyle = dark ? '#2b4a5a' : winter ? '#617eac' : '#487365';
    ctx.globalAlpha = .24 + i * .12;
    ctx.fill(ridge);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = wash(y0, h, dark ? '#355461' : horizon, dark ? '#293d49' : grass, pale);
  ctx.fillRect(0, y0, w, height - y0);

  if (winter || autumn) {
    ctx.fillStyle = wash(y0, h, dark ? '#566480' : winter ? '#ece6df' : '#edba73', pale);
    ctx.fillRect(0, y0, w, h - y0);
    for (let i = 0; i < 4; i++) {
      const path = new Path2D();
      path.moveTo(0, height);
      for (let x = 0; x <= w + 2; x += 2) {
        const y = h * (.498 + i * .102 + Math.sin(4.55 * x / w + i * 1.8) * .072);
        path.lineTo(x, y);
      }
      path.lineTo(w, height);
      ctx.fillStyle = wash(h * (.41 + i * .104), h * (.655 + i * .113),
        dark ? '#7f8491' : winter ? '#fff9f2' : '#ffd180', i === 3 ? pale : dark ? '#354154' : grass);
      ctx.fill(path);
      if (winter) {
        ctx.save();
        ctx.clip(path);
        for (let i = 0; i < w * .6; i++) {
          const x = rand(0, w), y = rand(y0, h * .9);
          const trace = new Path2D();
          trace.moveTo(x, y);
          trace.quadraticCurveTo(x + 11, y - 1.5, x + rand(15, 55), y - 1);
          stroke(trace, i % 3 ? '#ffffff59' : '#52629526', .62);
        }
        ctx.restore();
      }
    }
  } else {
    for (let i = 0; i < w; i++) {
      const x = rand(0, w), y = rand(.45, .92) * h;
      line(x, y, x + rand(1, 25), y, '#fff8de46', rand(.4, 1.6));
    }
  }
  if (spring || summer) {
    const clusters = [];
    ctx.lineCap = 'round';
    function branch(x, y, length, a, weight) {
      const endX = x + length * Math.cos(a), endY = y + length * Math.sin(a);
      const twig = new Path2D();
      twig.moveTo(x, y);
      twig.quadraticCurveTo(x + .55 * length, y + length * .14, endX, endY);
      stroke(twig, spring ? '#593737' : '#21392b', weight);
      if (weight < 1.2) {
        clusters.push([endX, endY]);
        return;
      }
      branch(endX, endY, length * .77, a + rand(-.5, .5), weight * .63);
      branch(endX, endY, length * .66, a + rand(-.9, .63), weight * .52);
    }
    branch(-14, .08 * h, w * .153, .21, 12);
    branch(-16, .19 * h, w * .098, .62, 8);
    for (const [cx, cy] of clusters) {
      for (let i = 0; i < (summer ? 46 : 17); i++) {
        const x = cx + rand(-36, 36) * scale, y = cy + rand(-23, 23) * scale;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rand(0, tau));
        ctx.scale(scale, scale);
        ctx.fillStyle = spring ? (rand() < .4 ? '#ffe5df' : '#f19996') : (rand() < .4 ? bright : shade);
        ctx.globalAlpha = rand(.54, .97);
        if (summer) ctx.fill(leaf);
        else {
          for (let j = 0; j < 5; j++) { ctx.rotate(tau / 5); ctx.fill(petal); }
          disc(0, 0, 1.7, '#d07759');
        }
        ctx.restore();
      }
    }
  }

  const plants = Array.from({ length: Math.ceil(w * (winter ? .145 : .49)) }, () => {
    const x = winter ? (.08 + rand(-.095, .095) + rand(-.053, .053)) * w : rand(0, w);
    const edge = Math.abs(x / w - .53);
    const size = reeds ? .27 + .79 * edge : autumn ? .38 : winter ? .245 * (.78 + .2 * Math.sin(x / 50)) : .29;
    const color = winter ? '#7887a3' : rand() < .45 ? bright : shade;
    return { x, y: h, length: h * size * rand(.42, 1), tint: color,
      tip: rand() < .29, lean: rand(-.19, .28) };
  }).filter(p => (autumn || reeds) || Math.abs(p.x / w - .51) > .315);
  const flakes = Array.from({ length: winter ? 290 : 87 }, () => ({
    x: rand(.01, .97) * w, y: rand(summer ? .25 : .45, .85) * h, speed: rand(.4, 1), phase: rand(0, tau),
  }));
  const groundMist = wash(h * .78, h * .985, pale + '00', pale);
  let source = 0;
  // A travelling gust reaches nearby plants first. Short blades respond faster.
  function field(t) {
    const strength = (x, y) => {
      const age = t - Math.abs(x - source) / Math.max(310, w * .63) + .12 * Math.sin(y / 50);
      if (t <= 0 || age <= 0 || age >= 3.5) return 0;
      return Math.sin(age * Math.PI / 3.5) ** 2 * (1 + .28 * Math.sin(age * 5 + y / 30));
    };
    for (const p of plants) {
      const bend = strength(p.x, p.y);
      const x = p.x + p.length * (.135 + p.lean + .38 * bend);
      const y = p.y - p.length * (1 - .159 * bend);
      const stem = new Path2D();
      stem.moveTo(p.x, p.y);
      stem.quadraticCurveTo(p.x, p.y - p.length * .7, x, y);
      stem.quadraticCurveTo(p.x + (winter ? 1.5 : 5), p.y - p.length * .69, p.x + 2, p.y);
      ctx.fillStyle = p.tint;
      ctx.fill(stem);
      if (p.tip && (reeds || autumn || winter)) {
        const tip = new Path2D();
        tip.moveTo(x, y);
        const n = 12 * scale + 14 * bend;
        tip.quadraticCurveTo(x + n * .35, y - 24 * scale, x + n, y - 32 * scale);
        tip.quadraticCurveTo(x + n * .85, y - 13 * scale, x, y);
        ctx.fill(tip);
        for (let k = 1; k <= 6; k++) {
          const u = x + n * k / 8, v = y - k * 4 * scale;
          line(u, v, u + 8 * scale, v - 11 * scale, p.tint, .47);
        }
      }
    }
    ctx.fillStyle = groundMist;
    ctx.fillRect(0, h * .78, w, h * .22);
    for (const p of flakes) {
      const force = strength(p.x, p.y);
      const drift = p.speed * force;
      ctx.save();
      ctx.translate(p.x + drift * 99, p.y + Math.sin(p.phase + t * 2) * 15 * force);
      ctx.rotate(p.phase + drift * 3);
      if (spring) {
        ctx.fillStyle = p.speed < .6 ? '#f19091' : '#fff0e2';
        ctx.scale(.7, p.speed);
        ctx.fill(petal);
      } else if (summer) {
        glow(0, 0, 9 + 18 * p.speed, '#fffade64');
        ctx.fillStyle = '#16492631';
        ctx.fill(leaf);
      } else {
        ctx.rotate(-p.phase - drift * 3);
        ctx.globalAlpha = .27 + .63 * Math.min(1, force);
        line(0, 0, 2 + (winter ? 34 : 14) * drift, -1.2 * force, '#fffef0', p.speed);
      }
      ctx.restore();
    }
  }
  return motion({
    tone: dark ? 'pine' : winter ? 'frost' : autumn ? 'sand' : 'lake', duration: 5.4,
    enter() { source = .13 * w; return true; },
    input(x, y, event, active) {
      if (active && event.type !== 'pointerdown') return false;
      source = x;
      return true;
    },
    foreground: () => field(0), paint: field,
  });
}
