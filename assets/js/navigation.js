(() => {
  const mast = document.querySelector('#mast');
  const feeds = document.querySelector('#feeds');
  const menu = document.querySelector('#menu');
  const sections = document.querySelector('#sections');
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
  document.querySelector('#theme-toggle').onclick = window.toggleTheme;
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
