
  (function () {
    const overlay = document.getElementById('shortcut-overlay');
    const article = document.getElementById('article');
    const postContent = document.getElementById('post-content');
    const comments = document.getElementById('post-comments');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const prevUrl = article ? article.dataset.shortcutPrev : '';
    const nextUrl = article ? article.dataset.shortcutNext : '';
    let gSequenceAt = 0;

    function isEditableTarget(target) {
      if (!target) {
        return false;
      }
      const tagName = target.tagName;
      if (!tagName) {
        return false;
      }
      if (target.isContentEditable) {
        return true;
      }
      return ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tagName);
    }

    function scrollPageBy(top) {
      window.scrollBy({
        top,
        behavior: prefersReducedMotion ? 'auto' : 'smooth'
      });
    }

    function scrollToPosition(top) {
      window.scrollTo({
        top,
        behavior: prefersReducedMotion ? 'auto' : 'smooth'
      });
    }

    function scrollToElement(element) {
      if (!element) {
        return;
      }
      const top = element.getBoundingClientRect().top + window.scrollY - 12;
      scrollToPosition(Math.max(top, 0));
    }

    function navigateTo(url) {
      if (!url) {
        return;
      }
      window.location.href = url;
    }

    function toggleOverlay(force) {
      if (!overlay) {
        return;
      }
      const shouldShow = typeof force === 'boolean' ? force : overlay.hidden;
      overlay.hidden = !shouldShow;
    }

    function updateShortcutAvailability() {
      const availability = {
        content: Boolean(postContent),
        comments: Boolean(comments),
        prev: Boolean(prevUrl),
        next: Boolean(nextUrl)
      };

      document.querySelectorAll('[data-requires]').forEach(function (node) {
        node.hidden = !availability[node.dataset.requires];
      });
    }

    document.addEventListener('keydown', function (event) {
      if (document.querySelector('dialog[open]') || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (overlay.hidden && isEditableTarget(event.target) &&
          !(event.key === 's' && event.target.matches('#theme-toggle, #theme-picker, #theme-system'))) return;
      if (event.key === '?') {
        event.preventDefault();
        toggleOverlay();
        return;
      }

      if (!overlay.hidden && event.key === 'Escape') {
        event.preventDefault();
        toggleOverlay(false);
        return;
      }

      if (!overlay.hidden) {
        return;
      }

      const viewportStep = Math.max(window.innerHeight * 0.12, 72);
      const halfPage = window.innerHeight * 0.5;

      if (event.key === 'j') {
        event.preventDefault();
        scrollPageBy(viewportStep);
        return;
      }

      if (event.key === 'k') {
        event.preventDefault();
        scrollPageBy(-viewportStep);
        return;
      }

      if (event.key === 'd') {
        event.preventDefault();
        scrollPageBy(halfPage);
        return;
      }

      if (event.key === 'u') {
        event.preventDefault();
        scrollPageBy(-halfPage);
        return;
      }

      if (event.key === 's' && typeof window.toggleTheme === 'function') {
        event.preventDefault();
        window.toggleTheme();
        return;
      }

      if (event.key === 'l') {
        const langBtn = document.querySelector('.lang-switch-btn');
        if (langBtn) {
          event.preventDefault();
          langBtn.click();
        }
        return;
      }

      if (event.key === 'g') {
        const now = Date.now();
        if (now - gSequenceAt < 600) {
          event.preventDefault();
          gSequenceAt = 0;
          scrollToPosition(0);
          return;
        }
        gSequenceAt = now;
        return;
      }

      gSequenceAt = 0;

      if (event.key === 'G') {
        event.preventDefault();
        scrollToPosition(document.documentElement.scrollHeight);
        return;
      }

      if (event.key === 't' && postContent) {
        event.preventDefault();
        scrollToElement(postContent);
        return;
      }

      if (event.key === 'c' && comments) {
        event.preventDefault();
        scrollToElement(comments);
        return;
      }

      if (event.key === '[' && prevUrl) {
        event.preventDefault();
        navigateTo(prevUrl);
        return;
      }

      if (event.key === ']' && nextUrl) {
        event.preventDefault();
        navigateTo(nextUrl);
      }
    });

    if (overlay) {
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) {
          toggleOverlay(false);
        }
      });
    }

    updateShortcutAvailability();
  })();
