(() => {
  const button = document.querySelector('#ambience');
  const tracks = JSON.parse(button.dataset.tracks);
  const playing = new Map();
  const strokes = button.querySelectorAll('path');
  const grip = document.querySelector('.mast-string > .string-grip');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const samples = new Float32Array(512);
  let selected, context, pending, analyser, timer, inView = false;

  // Read the mixed output, so scene changes move the string through the crossfade.
  function pulse() {
    analyser.getFloatTimeDomainData(samples);
    const size = Math.floor(samples.length / strokes.length);
    let total = 0;
    strokes.forEach((stroke, index) => {
      let power = 0;
      for (let i = index * size; i < (index + 1) * size; i++) power += samples[i] ** 2;
      const level = Math.min(1, Math.sqrt(power / size) * 28);
      stroke.style.transform = 'scaleY(' + (.48 + level) + ')';
      total += level;
    });
    grip.style.setProperty('--resonance', .56 + .72 * total / strokes.length);
  }

  function syncMotion() {
    if (playing.size && inView && !document.hidden && !reduced.matches) {
      timer ??= setInterval(pulse, 70);
    } else if (timer != null) {
      clearInterval(timer);
      timer = null;
      for (const stroke of strokes) stroke.style.removeProperty('transform');
      grip.style.removeProperty('--resonance');
    }
  }
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncMotion();
  }).observe(button);
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);

  function update(error = false) {
    const active = Boolean(playing.size || pending);
    const action = error ? button.dataset.error : active ? button.dataset.stop : button.dataset.play;
    button.title = action + ' · ' + selected.name;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', active);
    button.setAttribute('aria-busy', Boolean(pending));
    button.disabled = false;
    syncMotion();
  }

  function fadeOut(seconds) {
    for (const [source, gain] of playing) {
      const now = context.currentTime;
      const volume = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(volume, now);
      gain.linearRampToValueAtTime(0, now + seconds);
      source.stop(now + seconds);
    }
  }

  function stop(error = false) {
    pending?.abort();
    pending = null;
    fadeOut(.12);
    playing.clear();
    update(error);
  }

  async function play() {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    update();
    try {
      // The first audio context and the first network request both require a click.
      if (!context) {
        context = new AudioContext();
        analyser = context.createAnalyser();
        analyser.fftSize = samples.length;
        analyser.connect(context.destination);
      }
      await context.resume();
      const response = await fetch(selected.src, { signal: request.signal });
      if (!response.ok) throw new Error('Audio request failed: ' + response.status);
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      // Decoding cannot be aborted. A later click may have stopped or changed the track.
      if (request.signal.aborted) return;

      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(analyser);
      source.onended = () => {
        playing.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      const duration = playing.size ? .86 : .35;
      fadeOut(duration);
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.55, now + duration);
      source.start(now);
      playing.set(source, gain.gain);
      pending = null;
      update();
    } catch (error) {
      if (request.signal.aborted) return;
      stop(true);
      console.error(error);
    }
  }

  function select(scene) {
    selected = tracks[scene];
    button.dataset.scene = scene;
    if (playing.size || pending) play();
    else update();
  }

  if (document.querySelector('.footer-gallery')) {
    document.addEventListener('xian-scene', event => select(event.detail));
  } else {
    const names = Object.keys(tracks);
    select(names[Math.floor(Math.random() * names.length)]);
  }

  button.addEventListener('click', () => {
    if (playing.size || pending) stop();
    else play();
  });
  window.addEventListener('pagehide', () => {
    pending?.abort();
    pending = null;
    playing.clear();
    context?.close();
    context = analyser = null;
    if (selected) update();
  });
})();
