import { sequence } from './sequence.js';

export const tau = Math.PI * 2;
export const limit = x => Math.max(0, Math.min(1, x));
export const mix = (a, b, t) => a + t * (b - a);

export function tint(a, b, amount) {
  const rgb = [1, 3, 5].map(i => {
    const channel = color => parseInt(color.slice(i, i + 2), 16);
    return Math.round(mix(channel(a), channel(b), limit(amount)));
  });
  return 'rgb(' + rgb.join(',') + ')';
}

export function studio(canvas, { w, h, d, seed }, salt) {
  const ctx = canvas.getContext('2d');
  const rand = sequence(seed + salt);

  function wash(y0, y1, ...colors) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  function disc(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }

  function glow(x, y, r, hex) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hex);
    g.addColorStop(1, hex.slice(0, 7) + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function stroke(path, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }

  function line(x, y, u, v, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }

  // The link area is static. Only cache the portion of the scene that moves.
  function capture(y = 0) {
    const top = Math.floor(y * d);
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = Math.ceil(h * d) - top;
    image.getContext('2d').drawImage(canvas, 0, -top);
    return function restore() {
      ctx.save();
      ctx.resetTransform();
      ctx.drawImage(image, 0, top);
      ctx.restore();
      return image;
    };
  }

  // Prepared pictures stay still until they are on screen. A disturbance only
  // requests frames for its lifetime, preserving the last frame during a dissolve.
  function motion({ tone, duration, paint, input, enter, top = 0, foreground }) {
    let frame, start, restore;
    if (foreground) {
      restore = capture(top);
      foreground();
    }
    function stop(freeze = false) {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      if (!freeze) {
        restore();
        foreground?.();
      }
    }
    function tick(now) {
      const t = Math.max(0, (now - start) / 1000);
      if (t >= duration) return stop();
      const image = restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      paint(t, image);
      ctx.restore();
      frame = requestAnimationFrame(tick);
    }
    function run() {
      restore ??= capture(top);
      start = performance.now();
      if (!frame) frame = requestAnimationFrame(tick);
    }
    function disturb(event) {
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
      if (y < h && input(x, y, event, !!frame)) run();
    }
    return { tone, disturb, stop, enter() { if (!frame && enter?.()) run(); } };
  }

  return { ctx, rand, wash, disc, glow, stroke, line, capture, motion };
}
