(() => {
  const root = document.documentElement;
  const picker = document.getElementById('theme-picker');
  const toggle = document.getElementById('theme-toggle');
  const panel = document.getElementById('theme-panel');
  const rail = document.getElementById('theme-stops');
  const tip = document.getElementById('theme-tip');
  const follow = document.getElementById('theme-system');
  const stops = [...rail.querySelectorAll('.theme-stop')];
  const system = matchMedia('(prefers-color-scheme: dark)');
  let mode, selected, initial, pointed, previewTimer;
  rail.style.setProperty('--spacing', 100 / stops.length + '%');

  function paint(stop) {
    const name = stop.dataset.xianPalette;
    if (root.dataset.xianPalette !== name) root.dataset.xianPalette = name;
  }

  const position = stop => (stops.indexOf(stop) + .5) / stops.length * 100 + '%';

  function mark(stop) {
    rail.style.setProperty('--selection', position(stop));
    rail.setAttribute('aria-valuenow', stops.indexOf(stop) + 1);
    rail.setAttribute('aria-valuetext', stop.dataset.name);
  }

  function restore() {
    clearTimeout(previewTimer);
    pointed?.classList.remove('pointed');
    pointed = null;
    tip.hidden = true;
    mark(selected);
    paint(selected);
  }

  function resolveMode(choice) {
    return choice === 'system' ? (system.matches ? 'dark' : 'light') : choice;
  }

  function sync() {
    const choice = localStorage.getItem('theme') || 'system';
    mode = resolveMode(choice);
    if (mode !== (root.dataset.xianTheme || 'light')) {
      if (mode === 'dark') root.dataset.xianTheme = 'dark';
      else root.removeAttribute('data-xian-theme');
      updateGiscusTheme(mode);
    }
    follow.ariaPressed = choice === 'system';
    const action = mode === 'dark' ? toggle.dataset.light : toggle.dataset.dark;
    toggle.setAttribute('aria-label', action);
    toggle.title = action + ' (S)';
    const name = localStorage.getItem('xian-palette') || 'rose-pine';
    selected = stops.find(stop => stop.dataset.xianPalette === name);
    restore();
  }

  function updateGiscusTheme(theme) {
    const iframe = document.querySelector('iframe.giscus-frame');
    if (!iframe || !iframe.contentWindow) {
      return;
    }
    const giscusThemeMap = window.__giscusThemeMap || { light: 'light', dark: 'dark' };
    iframe.contentWindow.postMessage(
      {
        giscus: {
          setConfig: {
            theme: theme === 'dark' ? giscusThemeMap.dark : giscusThemeMap.light
          }
        }
      },
      'https://giscus.app'
    );
  }

  function setMode(value) {
    localStorage.setItem('theme', value);
    if (resolveMode(value) === mode) sync();
    else window.turnSignal(sync);
  }

  window.toggleTheme = () => setMode(mode === 'dark' ? 'light' : 'dark');
  toggle.addEventListener('click', window.toggleTheme);
  follow.addEventListener('click', () => setMode(follow.ariaPressed === 'true' ? mode : 'system'));

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    picker.setAttribute('aria-expanded', 'false');
    restore();
  }

  picker.addEventListener('click', () => {
    if (!panel.hidden) return close();
    initial = selected;
    panel.hidden = false;
    picker.setAttribute('aria-expanded', 'true');
    rail.focus({ preventScroll: true });
  });
  function dismiss(event) {
    if (!picker.contains(event.target) && !toggle.contains(event.target) && !panel.contains(event.target)) close();
  }
  document.addEventListener('pointerdown', dismiss);
  document.addEventListener('focusin', dismiss);
  window.addEventListener('scroll', close, { passive: true });
  window.addEventListener('pagehide', close);

  function select(stop) {
    selected = stop;
    localStorage.setItem('xian-palette', stop.dataset.xianPalette);
    mark(stop);
    paint(stop);
  }

  function choose(stop) {
    select(stop);
    const keyboard = rail.matches(':focus-visible');
    close();
    if (keyboard) picker.focus({ preventScroll: true });
  }

  function point(stop) {
    if (pointed === stop) return;
    pointed?.classList.remove('pointed');
    pointed = stop;
    stop.classList.add('pointed');
    tip.textContent = stop.dataset.name;
    tip.style.setProperty('--point', position(stop));
    tip.hidden = false;
    // Skimming across the string should not repaint every scene on the way.
    clearTimeout(previewTimer);
    if (stop !== selected) previewTimer = setTimeout(() => paint(stop), 100);
  }

  function at(event) {
    const box = rail.getBoundingClientRect();
    const index = Math.floor((event.clientX - box.left) / box.width * stops.length);
    return stops[Math.max(0, Math.min(index, stops.length - 1))];
  }
  rail.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    rail.setPointerCapture(event.pointerId);
    point(at(event));
  });
  rail.addEventListener('pointermove', event => {
    if (event.isPrimary) point(at(event));
  });
  rail.addEventListener('pointerup', event => {
    if (rail.hasPointerCapture(event.pointerId)) choose(at(event));
  });
  rail.addEventListener('pointerleave', event => {
    if (!rail.hasPointerCapture(event.pointerId)) restore();
  });
  rail.addEventListener('pointercancel', restore);
  rail.addEventListener('blur', restore);
  document.addEventListener('keydown', event => {
    if (panel.hidden || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const index = stops.indexOf(selected);
    let next;
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        if (selected !== initial) select(initial);
        close();
        picker.focus({ preventScroll: true });
        return;
      case 'ArrowLeft': case 'ArrowDown': next = (index + stops.length - 1) % stops.length; break;
      case 'ArrowRight': case 'ArrowUp': next = (index + 1) % stops.length; break;
      case 'Home': next = 0; break;
      case 'End': next = stops.length - 1; break;
      case 'Enter': case ' ':
        if (event.target !== rail) return;
        event.preventDefault();
        choose(pointed || selected);
        return;
      default: return;
    }
    event.preventDefault();
    rail.focus({ preventScroll: true });
    select(stops[next]);
    point(selected);
  });

  system.addEventListener('change', sync);
  window.addEventListener('storage', event => {
    if (event.key === 'theme' || event.key === 'xian-palette' || event.key === null) sync();
  });
  window.addEventListener('pageshow', sync);
  sync();
})();
