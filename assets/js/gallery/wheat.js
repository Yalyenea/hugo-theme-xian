import { sequence } from './sequence.js';

const tau = 2 * Math.PI;
const ear = new Path2D();
const awns = new Path2D();
for (let i = 0; i < 15; i++) {
  const side = i % 2 ? -1 : 1;
  const x = side * (3.6 - i * .12), y = -i * 2.45;
  ear.moveTo(0, y);
  ear.quadraticCurveTo(x * 1.4, y - 3, x, y - 9);
  ear.quadraticCurveTo(-x * .16, y - 6, 0, y);
  awns.moveTo(x, y - 9);
  awns.lineTo(x + side * (6 - i * .24), y - 24);
}
const petal = new Path2D('M0 1 C-5 -2 -13 -5 -12 -11 Q-9 -15 -6 -14 Q0 -18 5 -14 Q12 -14 11 -8 Q9 -2 0 1');

export function wheat(canvas, { w, h, height, d, seed, paper, dark }) {
  const ctx = canvas.getContext('2d');
  const rand = sequence(seed + 27);
  const scale = Math.min(1.5, h / 510, w / 540 + .1);
  const backdrop = ctx.createLinearGradient(0, 0, 0, h);
  backdrop.addColorStop(0, paper);
  backdrop.addColorStop(.2, dark ? '#384069' : '#8fc7d2');
  backdrop.addColorStop(.51, dark ? '#e29677' : '#fff2c5');
  backdrop.addColorStop(.52, dark ? '#c07941' : '#e7ac48');
  backdrop.addColorStop(1, dark ? '#5b3b37' : '#b17129');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, w, h);

  function oval(x, y, rx, ry, angle, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    const x = rand(-.1, 1) * w, y = rand(.16, .42) * h, size = rand(.025, .09) * h;
    ctx.fillStyle = dark ? '#ffceac35' : '#fffbeccb';
    ctx.beginPath();
    for (let j = 0; j < 14; j++) {
      const dx = rand(-2.5, 2.5), r = size * rand(.3, 1) * (1 - Math.abs(dx) * .28);
      ctx.moveTo(x + size * dx + r, y);
      ctx.ellipse(x + size * dx, y, r, r * .57, 0, Math.PI, tau);
    }
    ctx.fill();
    oval(x, y, size * 3, size * .085, 0, ctx.fillStyle);
    oval(x + size, y + size * .18, size * 1.9, size * .045, 0, ctx.fillStyle);
  }

  const peak = rand(.21, .34);
  const crest = u => h * (.45 - .055 * Math.cos((u - peak) * 7.6) + .011 * Math.sin(u * 17));
  ctx.fillStyle = dark ? '#696356' : '#91a678';
  ctx.beginPath();
  ctx.moveTo(0, h * .54);
  for (let x = 0; x <= w; x++) ctx.lineTo(x, h * (.415 + .028 * Math.sin(x / w * 12.2) + rand(0, .009)));
  ctx.lineTo(w, h * .55);
  ctx.fill();

  // A white windmill and cypress trees set the scale of the far hill.
  for (let i = 0; i < 14; i++) {
    const u = peak + rand(.09, .22), size = rand(6, 21) * scale;
    oval(w * u, crest(u) - size * .68, size * .27, size, -.06, dark ? '#3c4446' : '#526650');
  }
  ctx.save();
  ctx.translate(peak * w, crest(peak));
  ctx.scale(scale, scale);
  ctx.fillStyle = dark ? '#d6ad83' : '#fff3d5';
  ctx.fill(new Path2D('M-16 3 L-10 -43 H10 L16 3Z'));
  ctx.fillStyle = '#a85439';
  ctx.fill(new Path2D('M-15 -40 L0 -54 L15 -40Z'));
  ctx.fillStyle = '#654334';
  ctx.fillRect(-3, -12, 7, 13);
  ctx.translate(0, -39);
  ctx.rotate(.5);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#654334';
    ctx.fillRect(-1, -40, 1.8, 41);
    ctx.fillRect(0, -39, 6, 26);
    ctx.fillStyle = '#f4c98e';
    for (let y = -38; y < -14; y += 4) ctx.fillRect(1, y, 4, 3);
  }
  oval(0, 0, 2.6, 2.6, 0, '#462d20');
  ctx.restore();

  for (let k = 0; k < 5; k++) {
    const light = ['#df9e39', '#ffd770', '#d69337', '#f1b950', '#db983b'];
    const shade = ['#bc763d', '#e89846', '#b06433', '#c07c42', '#97562b'];
    const band = ctx.createLinearGradient(0, (.38 + k * .048) * h, 0, (.52 + k * .052) * h);
    band.addColorStop(0, (dark ? shade : light)[k]);
    band.addColorStop(1, dark ? '#985036' : '#c98339');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x++) {
      const u = x / w;
      const y = k === 0 ? crest(u) : h * (.495 + k * .045 + .041 * Math.sin(8 * u + k * 1.4));
      ctx.lineTo(x, y - rand(0, 4));
    }
    ctx.lineTo(w, h);
    ctx.fill();
    if (k === 0) {
      for (let i = 0; i < w * 2; i++) {
        const x = rand(0, w);
        ctx.fillStyle = i % 2 ? '#ffe3a04f' : '#8a512823';
        ctx.fillRect(x, crest(x / w) + rand(1, h * .106), rand(1, 5), .8);
      }
    }
  }
  const straw = dark ? ['#db934a', '#edbe67', '#b26840', '#ffcf75', '#995435']
    : ['#ffc85d', '#ffe493', '#cd832c', '#e59a29', '#ffefb0'];
  const field = [];
  function stalk(x, y, size, angle, color, flower) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0, 100, 190 * Math.sin(angle), 225);
    ctx.strokeStyle = flower ? '#606935' : color;
    ctx.lineWidth = flower ? 1.9 : 1.35;
    ctx.stroke();
    if (flower) {
      ctx.scale(1.05, .74);
      for (const tint of ['#b6342a', '#ff6749', '#dc3323', '#ec432c', '#fe583b']) {
        ctx.fillStyle = tint;
        ctx.fill(petal);
        ctx.rotate(tau / 5);
      }
      oval(0, 0, 4, 3.6, 0, '#442637');
    } else {
      ctx.fillStyle = color;
      ctx.fill(ear);
      ctx.lineWidth = .55;
      ctx.stroke(awns);
    }
    ctx.restore();
  }
  for (let row = 0; row < 5; row++) {
    ctx.globalAlpha = .45 + row * .12;
    const size = scale * (.16 + row * .118);
    for (let x = -12; x < w + 26; x += rand(5, 10) * size + 1) {
      const wave = Math.sin(10 * x / w + row) + .38 * Math.sin(28 * x / w + .7 * row);
      const y = h * (.558 + .069 * row + wave * .027 + rand(-.036, .036));
      const angle = -.23 + .23 * wave + rand(-.27, .25);
      const bloom = row < 4 && rand() < .017;
      stalk(x, y, size * rand(.68, 1.3), angle, straw[Math.floor(rand(0, straw.length))], bloom);
    }
  }
  ctx.globalAlpha = 1;

  for (let x = -20; x < w + 36; x += rand(7, 14) * scale) {
    const angle = -.22 + .21 * Math.sin(x * .024) + rand(-.26, .19);
    const y = h * rand(.605, .89);
    const size = scale * rand(.82, 1.42);
    field.push({ x, y, size, angle, color: straw[Math.floor(rand(0, straw.length))] });
  }
  const flowers = Math.round(6 + w / 160);
  for (let i = 0; i < flowers; i++) {
    const x = w * (i < flowers * .6 ? rand(.55, .91) : rand(.03, .39));
    field.push({ x, y: rand(.48, .8) * h, size: rand(.62, 1.45) * scale, angle: rand(-.6, .2), flower: true });
  }
  field.sort((a, b) => a.y - b.y);
  const base = document.createElement('canvas');
  base.width = canvas.width;
  base.height = Math.ceil(h * d);
  base.getContext('2d').drawImage(canvas, 0, 0);
  const edge = ctx.createLinearGradient(0, .8 * h, 0, h);
  edge.addColorStop(0, dark ? '#30242b00' : '#faedcf00');
  edge.addColorStop(1, dark ? '#30242b' : '#faedcf');
  let frame, gust;

  function sway(now) {
    const age = gust ? (now - gust.start) / 1000 : 0;
    ctx.drawImage(base, 0, 0, w, h);
    for (const s of field) {
      const t = gust ? age - Math.abs(s.x - gust.x) / Math.max(385, w) : -1;
      const bend = t > 0 ? .36 * Math.sin(6 * t) * Math.exp(-2.7 * t) : 0;
      stalk(s.x + 100 * bend * s.size, s.y + 12 * Math.abs(bend), s.size, s.angle + bend, s.color, s.flower);
    }
    ctx.fillStyle = edge;
    ctx.fillRect(0, .8 * h, w, height - .8 * h);
    frame = gust && age < 3 ? requestAnimationFrame(sway) : 0;
  }
  sway(0);

  function disturb(event) {
    const bounds = canvas.getBoundingClientRect();
    const y = event.clientY - bounds.top;
    if (y < h * .4 || y > h || frame) return;
    gust = { x: event.clientX - bounds.left, start: performance.now() };
    frame = requestAnimationFrame(sway);
  }
  function stop(freeze = false) {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    gust = null;
    if (!freeze) sway(0);
  }
  return { disturb, stop };
}
