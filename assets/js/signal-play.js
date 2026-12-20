(() => {
  const stage = document.querySelector(".intro .site-signal");
  const pluck = stage.querySelector(".signal-pluck");
  const shuffle = document.querySelector(".signal-shuffle");
  const canvas = stage.querySelector("canvas");
  let ctx;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const compact = matchMedia("(max-width: 600px)");
  const { PI, sin, cos, abs, exp } = Math;
  const clamp = (x, low, high) => Math.max(low, Math.min(x, high));

  // Sample the same polar curves as scripts/generate_signal.py in SVG units.
  let samples;
  const sampleCurve = () => Array.from({ length: 1100 }, (_, i) => {
    const theta = PI * (i / 550 - 1);
    const a = theta - 0.24 + (theta < -PI + 0.24 ? 2 * PI : 0);
    return { phase: PI / 2 * sin(theta), a, x: cos(a), y: sin(a) };
  });

  function spring(value) {
    return { value, target: value, speed: 0 };
  }

  function createStrings() {
    const colors = stage.querySelectorAll(".signal-layer");
    return [-38, -4, 29].map((angle, i) => ({
      color: colors[i], stroke: getComputedStyle(colors[i]).stroke, angle, rest: angle,
      steering: spring(angle), gain: spring(1), pull: spring(0),
      x: spring(0), y: spring(0),
    }));
  }

  function refreshColors() {
    for (const s of strings) s.stroke = getComputedStyle(s.color).stroke;
  }

  let strings = createStrings();
  let stageWidth = stage.getBoundingClientRect().width;
  let drag, pulse, frame, previous;
  let moved = false;

  function draw(string, i, now) {
    const phase = PI / 2 * sin(string.steering.value * PI / 180);
    const age = pulse && (now - pulse.start - i * 55) / 900;
    const ringing = age > 0 && age < 1;
    const hasPull = string.pull.value !== 0;
    const paths = compact.matches ? [1] : [1, 0.92, 0.83];
    const curves = paths.map(() => new Path2D());
    const highlight = new Path2D();
    let lit = false;

    // Hover and pulses displace the same base curve until its steering changes.
    if (phase !== string.phase) {
      string.phase = phase;
      string.lengths ??= new Float64Array(samples.length);
      for (let k = 0; k < samples.length; k++) {
        const delta = samples[k].phase - phase;
        const denominator = 14 * sin(delta);
        const amplitude = abs(denominator) < 1e-10 ? 1 : abs(sin(14 * delta) / denominator);
        string.lengths[k] = 285 * amplitude ** 0.55;
      }
    }
    for (let k = 0; k < samples.length; k++) {
      const p = samples[k];
      const length = string.lengths[k] * string.gain.value;
      let offsetX = 0;
      let offsetY = 0;
      if (hasPull) {
        const dx = string.x.value - p.x * (70 + length);
        const dy = string.y.value - p.y * (70 + length);
        const pull = string.pull.value * exp(-(dx * dx + dy * dy) / 24000);
        offsetX = dx * pull;
        offsetY = dy * pull;
      }
      let wave = 0;
      let bright = false;
      if (ringing) {
        // Two wave fronts travel around the ring from the point of contact.
        const arc = abs(p.a - pulse.angle);
        const distance = Math.min(arc, 2 * PI - arc);
        const offset = distance - age * 4.2;
        wave = 32 * pulse.strength * (1 - age) * exp(-3 * offset * offset) * cos(10 * offset);
        bright = abs(offset) < 0.16;
      }
      for (let j = 0; j < paths.length; j++) {
        const radius = 70 + length * paths[j] + wave;
        const x = p.x * radius + offsetX;
        const y = p.y * radius + offsetY;
        curves[j].lineTo(x, y);
        if (j === 0 && bright) {
          if (lit) highlight.lineTo(x, y);
          else highlight.moveTo(x, y);
        }
      }
      lit = bright;
    }

    ctx.strokeStyle = string.stroke;
    curves.forEach((curve, j) => {
      curve.closePath();
      ctx.lineWidth = j ? 1 : 1.6;
      ctx.globalAlpha = j ? 0.34 : 1;
      ctx.stroke(curve);
    });
    if (ringing) {
      ctx.lineWidth = 3.6;
      ctx.globalAlpha = pulse.strength * (1 - age);
      ctx.stroke(highlight);
    }
  }

  function update(s, dt, frequency) {
    // Integrate in small steps so the rebound is stable at low frame rates.
    while (dt > 0 && !reduced.matches) {
      const step = Math.min(dt, 1 / 120);
      s.speed += ((s.target - s.value) * frequency ** 2 - 1.35 * frequency * s.speed) * step;
      s.value += s.speed * step;
      dt -= step;
    }
    if (reduced.matches || (abs(s.value - s.target) < 0.0005 && abs(s.speed) < 0.005)) {
      s.value = s.target;
      s.speed = 0;
    }
  }

  function hideCanvas() {
    if (canvas.hidden) return;
    canvas.hidden = true;
    // The static SVG takes over. Release the high-DPI backing buffer.
    canvas.width = canvas.height = 0;
  }

  function render(now) {
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    frame = 0;
    if (pulse && (reduced.matches || now - pulse.start > 1010)) pulse = null;
    let playing = !!pulse;
    strings.forEach((string, i) => {
      for (const s of [string.steering, string.gain, string.pull, string.x, string.y]) {
        const speed = s === string.x || s === string.y ? 44 : 26;
        update(s, dt, speed - 4 * i);
        if (s.value !== s.target || s.speed) playing = true;
      }
    });
    const hidden = !playing && strings.every(s =>
      s.steering.value === s.angle && s.gain.value === 1 && !s.pull.value);
    if (hidden) return hideCanvas();

    const size = Math.round(stageWidth * Math.min(devicePixelRatio || 1, 2));
    if (!size) return;
    if (canvas.hidden) canvas.hidden = false;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx ??= canvas.getContext("2d");
    samples ??= sampleCurve();
    ctx.setTransform(size / 800, 0, 0, size / 800, size / 2, size / 2);
    ctx.clearRect(-400, -400, 800, 800);
    ctx.lineJoin = "round";
    strings.forEach((string, i) => draw(string, i, now));
    if (playing) frame = requestAnimationFrame(render);
  }

  function play() {
    if (frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(render);
  }

  function position(event) {
    const box = stage.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * 800 / box.width - 400,
      y: (event.clientY - box.top) * 800 / box.height - 400,
    };
  }

  function release() {
    drag = null;
    for (const s of strings) {
      s.steering.target = s.rest;
      s.gain.target = 1;
      s.pull.target = 0;
    }
    play();
  }

  pluck.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    pluck.setPointerCapture(event.pointerId);
    drag = { ...position(event), id: event.pointerId };
    moved = false;
  });

  pluck.addEventListener("pointermove", event => {
    if (!event.isPrimary || (!drag && (reduced.matches || event.pointerType === "touch"))) return;
    const point = position(event);
    if (drag) {
      if (drag.id !== event.pointerId) return;
      const dx = point.x - drag.x;
      const dy = point.y - drag.y;
      if (!moved && Math.hypot(dx, dy) < 12) return;
      moved = true;
      for (const s of strings) {
        s.steering.target = s.rest + clamp(dx * 0.075, -24, 24);
        s.gain.target = clamp(1 - dy / 670, 0.5, 1.1);
        s.pull.target = 0;
      }
    } else {
      for (const s of strings) {
        if (!s.pull.value) {
          s.x = spring(point.x);
          s.y = spring(point.y);
        }
        s.x.target = point.x;
        s.y.target = point.y;
        s.pull.target = 0.4;
      }
    }
    play();
  });

  pluck.addEventListener("pointerleave", () => {
    if (drag) return;
    // A fast sweep leaves the strings vibrating even after the pointer exits.
    const { x, y } = strings[0];
    if (Math.hypot(x.speed, y.speed) > 1800 && !pulse) {
      pulse = { angle: Math.atan2(y.value, x.value), start: performance.now(), strength: 0.45 };
    }
    release();
  });
  pluck.addEventListener("lostpointercapture", release);
  pluck.addEventListener("click", event => {
    if (event.detail && moved) return;
    if (reduced.matches) {
      stage.animate({ opacity: [1, 1] }, 240);
      return;
    }
    const { x, y } = event.detail ? position(event) : { x: 0, y: -1 };
    pulse = { angle: Math.atan2(y, x), start: performance.now(), strength: 1 };
    play();
  });
  canvas.addEventListener("pulse", event => {
    pulse = { angle: -PI / 2, start: performance.now(), strength: Math.abs(event.detail) };
    play();
  });
  shuffle.addEventListener("click", () => {
    for (const s of strings) s.rest = s.angle + (Math.random() - 0.5) * 28;
    release();
  });

  function reset() {
    cancelAnimationFrame(frame);
    frame = drag = pulse = null;
    hideCanvas();
    samples = null;
    strings = createStrings();
  }

  window.addEventListener("pageswap", reset);
  window.addEventListener("pagehide", reset);
  reduced.addEventListener("change", reset);
  new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width;
    if (width) stageWidth = width;
    play();
  }).observe(stage);
  new MutationObserver(() => {
    refreshColors();
    play();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-xian-theme"] });
  shuffle.disabled = pluck.disabled = false;
})();
