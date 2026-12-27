(() => {
  const mast = document.querySelector('#mast');
  const feeds = document.querySelector('#feeds');
  const menu = document.querySelector('#menu');
  const sections = document.querySelector('#sections');
  // Clicking an already focused control can retain the keyboard focus ring and pin the mast.
  mast.addEventListener('pointerdown', event => {
    if (event.button === 0) event.target.closest(':focus-visible')?.blur();
  });

  function openMenu(open) {
    sections.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
  }
  menu.onclick = () => openMenu(!sections.classList.contains('open'));
  matchMedia('(max-width: 740px)').addEventListener('change', () => openMenu(false));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) openMenu(false);
    if (!feeds.contains(event.target)) feeds.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (feeds.open) {
      feeds.open = false;
      feeds.querySelector('summary').focus();
    }
    if (sections.classList.contains('open')) {
      openMenu(false);
      menu.focus();
    }
  });
  document.querySelector('.lang-switch-btn')?.addEventListener('click', event => {
    sessionStorage.setItem('xian-language', event.currentTarget.hreflang);
  });
  const mode = document.getElementById('list-mode');
  if (mode) {
    const root = document.documentElement;
    mode.hidden = false;
    mode.onclick = () => {
      const compact = root.toggleAttribute('data-compact');
      localStorage.setItem('list-mode', compact ? 'compact' : 'summary');
    };
    const sync = () => root.toggleAttribute('data-compact', localStorage.getItem('list-mode') === 'compact');
    window.addEventListener('pageshow', sync);
    window.addEventListener('storage', sync);
  }
  let last = scrollY;
  window.addEventListener('scroll', () => {
    if (Math.abs(scrollY - last) < 8) return;
    mast.classList.toggle('away', scrollY > 100 && scrollY > last && !sections.classList.contains('open'));
    last = scrollY;
  }, { passive: true });
})();

(() => {
  const string = document.querySelector('.mast-string');
  const grip = string.querySelector('.string-grip');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hangers = document.querySelectorAll('.nav-row > .brand, .mast .string-hanger, #theme-toggle');
  let drag, frame, left, right, weights, maxPull;
  let offset = 0;

  function measure() {
    cancelAnimationFrame(frame);
    const bounds = string.getBoundingClientRect();
    const handle = grip.getBoundingClientRect();
    left = handle.left - bounds.left;
    right = bounds.right - handle.right;
    // Keep the sloping string above the stationary search icon.
    const search = document.querySelector('#open-search svg').getBoundingClientRect();
    const clearance = search.top - (bounds.top + bounds.height / 2) - 2;
    maxPull = Math.min(52, right * clearance / (bounds.right - search.left));
    // Each hanger follows its point on the two straight lengths of string.
    weights = Array.from(hangers, item => {
      const box = item.getBoundingClientRect();
      const x = item.matches('.brand') ? box.right : box.left + box.width / 2;
      return box.width ? Math.min((x - bounds.left) / left, (bounds.right - x) / right, 1) : 0;
    });
  }

  function bend(y) {
    offset = y;
    string.style.setProperty('--left-angle', y ? Math.atan2(y, left) + 'rad' : '');
    string.style.setProperty('--right-angle', y ? Math.atan2(-y, right) + 'rad' : '');
    grip.style.translate = y ? '0 ' + y + 'px' : '';
    hangers.forEach((item, i) => {
      item.style.translate = y && weights[i] ? '0 ' + y * weights[i] + 'px' : '';
    });
  }

  function release(y) {
    if (reduced.matches) return bend(0);
    string.dispatchEvent(new CustomEvent('xian-pluck', { detail: y }));
    window.turnSignal();
    const start = performance.now();
    function ring(now) {
      const t = (now - start) / 1000;
      const amplitude = y * Math.exp(-7 * t);
      if (Math.abs(amplitude) < 0.1) return bend(0);
      bend(amplitude * Math.cos(25 * t));
      frame = requestAnimationFrame(ring);
    }
    frame = requestAnimationFrame(ring);
  }

  grip.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    measure();
    grip.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, start: event.clientY - offset };
  });
  grip.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dy = event.clientY - drag.start;
    const limit = dy < 0 ? 14 : maxPull;
    bend(limit * Math.tanh(dy / limit));
  });
  grip.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    release(Math.abs(offset) < 2 ? 12 : offset);
    drag = null;
  });
  grip.addEventListener('click', event => {
    if (event.detail || drag) return;
    measure();
    release(12);
  });
  function reset() {
    cancelAnimationFrame(frame);
    drag = null;
    if (offset) bend(0);
  }
  window.addEventListener('resize', reset);
  window.addEventListener('pagehide', reset);
  reduced.addEventListener('change', reset);
  grip.disabled = false;
})();
