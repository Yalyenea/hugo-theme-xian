(function () {
  const themeKey = 'theme';
  const themes = { light: 'light', dark: 'dark', system: 'system' };
  const lightThemeLabel = document.querySelector('meta[name="theme-switch-light-label"]');
  const darkThemeLabel = document.querySelector('meta[name="theme-switch-dark-label"]');
  const themeLabels = {
    light: lightThemeLabel ? lightThemeLabel.content : 'Switch to light mode',
    dark: darkThemeLabel ? darkThemeLabel.content : 'Switch to dark mode'
  };

  const system = matchMedia('(prefers-color-scheme: dark)');
  function getCurrentTheme() {
    const stored = localStorage.getItem(themeKey);
    if (stored && stored !== themes.system) return stored;
    return system.matches ? themes.dark : themes.light;
  }
  function setTheme() {
    const theme = getCurrentTheme();
    const root = document.documentElement;
    if (theme === themes.dark) {
      root.setAttribute('data-xian-theme', 'dark');
    } else {
      root.removeAttribute('data-xian-theme');
    }
    updateToggleButton(theme);
    updateGiscusTheme(theme);
    window.dispatchEvent(new CustomEvent('xian-pluck', { detail: theme === themes.dark ? 1 : -1 }));
  }
  function updateToggleButton(theme) {
    const button = document.getElementById('theme-toggle');
    if (!button) {
      return;
    }
    const isDark = theme === themes.dark;
    // aria describes the action (switch to the other mode); icon shows current mode.
    const nextAction = isDark ? themeLabels.light : themeLabels.dark;
    button.setAttribute('aria-label', nextAction);
    button.setAttribute('title', nextAction);
    button.dataset.theme = isDark ? 'dark' : 'light';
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
  window.toggleTheme = () => {
    const next = getCurrentTheme() === themes.dark ? themes.light : themes.dark;
    localStorage.setItem(themeKey, next);
    setTheme();
  };

  system.addEventListener('change', setTheme);
  updateToggleButton(getCurrentTheme());
})();
