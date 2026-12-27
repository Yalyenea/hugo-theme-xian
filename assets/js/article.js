(() => {
    const article = document.getElementById('article');
    if (!article) return;
    const codeCopyLabel = article.dataset.copy;
    const codeCopiedLabel = article.dataset.copied;
    const codePlainTextLabel = article.dataset.plain;
    function getCodeBlockLanguage(codeNode) {
      if (!codeNode) {
        return codePlainTextLabel;
      }

      if (codeNode.dataset.lang) {
        return codeNode.dataset.lang;
      }

      const languageClass = Array.from(codeNode.classList).find(function (className) {
        return className.indexOf('language-') === 0;
      });

      if (!languageClass) {
        return codePlainTextLabel;
      }

      return languageClass.replace('language-', '');
    }

    function enhanceCodeBlocks() {
      // Wrap standalone fenced code blocks (without language) so they share the same card and copy UI.
      document.querySelectorAll('.markdown-body pre').forEach(function (pre) {
        if (pre.closest('.highlight')) {
          return;
        }
        const codeNode = pre.querySelector('code');
        if (!codeNode || codeNode.classList.contains('language-pseudo')) {
          return;
        }
        const wrapper = document.createElement('div');
        wrapper.className = 'highlight';
        pre.parentNode.insertBefore(wrapper, pre);
        wrapper.appendChild(pre);
      });

      document.querySelectorAll('.markdown-body .highlight').forEach(function (block) {
        if (block.querySelector('.code-block-toolbar')) {
          return;
        }

        const codeNode = block.querySelector('code');
        if (!codeNode) {
          return;
        }

        const toolbar = document.createElement('div');
        const button = document.createElement('button');
        const language = document.createElement('span');
        const action = document.createElement('span');

        toolbar.className = 'code-block-toolbar';
        button.className = 'code-copy-button';
        button.type = 'button';
        button.setAttribute('aria-label', [getCodeBlockLanguage(codeNode), codeCopyLabel].join(' '));

        language.className = 'code-copy-language';
        language.textContent = getCodeBlockLanguage(codeNode);

        action.className = 'code-copy-action';
        action.textContent = codeCopyLabel;

        button.appendChild(language);
        button.appendChild(action);

        button.addEventListener('click', async function () {
          if (!navigator.clipboard) {
            return;
          }

          try {
            await navigator.clipboard.writeText(codeNode.textContent || '');
            button.dataset.copied = 'true';
            action.textContent = codeCopiedLabel;

            window.setTimeout(function () {
              delete button.dataset.copied;
              action.textContent = codeCopyLabel;
            }, 1600);
          } catch (error) {
            console.error('Failed to copy code block', error);
          }
        });

        toolbar.appendChild(button);
        block.insertBefore(toolbar, block.firstChild);
      });
    }

    function initToc() {
      const toc = document.getElementById('toc');
      if (!toc) {
        return;
      }

      const toggle = document.getElementById('toc-toggle');
      const body = document.getElementById('toc-body');
      const mq = window.matchMedia('(max-width: 1199px)');

      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      let currentSection;
      function revealCurrent() {
        if (body.hidden || !currentSection) return;
        const link = currentSection.link.getBoundingClientRect();
        const panel = body.getBoundingClientRect();
        let nextTop = body.scrollTop;
        if (link.top < panel.top) nextTop += link.top - panel.top;
        else if (link.bottom > panel.bottom) nextTop += link.bottom - panel.bottom;
        else return;
        body.scrollTo({ top: nextTop, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      }

      function setOpen(open) {
        body.hidden = mq.matches && !open;
        toggle.setAttribute('aria-expanded', !body.hidden);
        revealCurrent();
      }
      setOpen(false);
      mq.addEventListener('change', () => setOpen(false));
      toc.addEventListener('pointerenter', (event) => {
        if (mq.matches && event.pointerType === 'mouse') setOpen(true);
      });
      toc.addEventListener('pointerleave', (event) => {
        if (mq.matches && event.pointerType === 'mouse' && !body.contains(document.activeElement)) setOpen(false);
      });
      toggle.addEventListener('pointerdown', (event) => {
        if (event.isPrimary && event.pointerType !== 'mouse') setOpen(body.hidden);
      });
      toggle.addEventListener('click', (event) => {
        if (event.detail === 0) setOpen(body.hidden);
        else if (event.pointerType === 'mouse') setOpen(true);
      });
      document.addEventListener('click', (event) => {
        if (!mq.matches || body.hidden) return;
        if (!toc.contains(event.target) || event.target.closest('a')) setOpen(false);
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && mq.matches && !body.hidden) {
          setOpen(false);
          toggle.focus();
        }
      });
      const links = Array.from(toc.querySelectorAll('nav#TableOfContents a[href^="#"]'));
      if (!links.length) {
        return;
      }

      const sections = new Map();
      const headings = [];
      links.forEach(function (link) {
        const id = decodeURIComponent(link.getAttribute('href').slice(1));
        if (!id) {
          return;
        }
        const heading = document.getElementById(id);
        if (!heading) {
          return;
        }
        const mark = document.createElement('span');
        // Hugo inserts empty list levels when a post starts below h2.
        if (link.matches('a + ul a + ul a')) mark.className = 'subsection-detail';
        else if (link.matches('a + ul a')) mark.className = 'subsection';
        toggle.append(mark);
        sections.set(id, { link, mark });
        headings.push(heading);
      });

      if (!headings.length) {
        return;
      }

      function setActive(id) {
        const section = sections.get(id);
        if (section === currentSection) return;
        if (currentSection) {
          currentSection.link.removeAttribute('aria-current');
          currentSection.mark.classList.remove('is-active');
        }
        section.link.setAttribute('aria-current', 'location');
        section.mark.classList.add('is-active');
        currentSection = section;
        revealCurrent();
      }

      let activationLine;

      function updateActive() {
        activationLine ??= parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1;
        // A short final section may never reach the activation line.
        if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
          setActive(headings[headings.length - 1].id);
          return;
        }
        // Binary search the last heading whose top is at or above activationLine.
        let low = 0;
        let high = headings.length - 1;
        let currentIndex = 0;
        while (low <= high) {
          const mid = (low + high) >> 1;
          if (headings[mid].getBoundingClientRect().top <= activationLine) {
            currentIndex = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }
        setActive(headings[currentIndex].id);
      }

      let scheduled = false;
      function scheduleUpdate() {
        if (scheduled) {
          return;
        }
        scheduled = true;
        requestAnimationFrame(function () {
          scheduled = false;
          updateActive();
        });
      }

      window.addEventListener('scroll', scheduleUpdate, { passive: true });
      window.addEventListener('resize', function () {
        activationLine = undefined;
        scheduleUpdate();
      });
      window.addEventListener('hashchange', scheduleUpdate);
      new ResizeObserver(scheduleUpdate).observe(document.getElementById('post-content'));
      scheduleUpdate();
    }

    function initBlockLinks(container) {
      if (!container) {
        return;
      }
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const timers = new WeakMap();

      function parseBlockId(rawHash) {
        if (!rawHash || rawHash === '#') return '';
        let decoded = rawHash.slice(1);
        try {
          decoded = decodeURIComponent(decoded);
        } catch {
          return '';
        }
        if (decoded.startsWith('^')) {
          return 'block-' + decoded.slice(1);
        }
        if (decoded.startsWith('block-')) {
          return decoded;
        }
        return '';
      }

      function focusBlock(rawHash, smooth) {
        const id = parseBlockId(rawHash);
        if (!id) return false;
        const anchor = document.getElementById(id);
        if (!anchor) return false;

        // Open any enclosing collapsed callout or <details> before scrolling.
        for (let node = anchor.parentElement; node; node = node.parentElement) {
          if (node.tagName === 'DETAILS' && !node.open) {
            node.open = true;
          }
        }

        const highlight = anchor.classList.contains('block-anchor')
          ? (anchor.parentElement || anchor)
          : anchor;

        highlight.scrollIntoView({
          behavior: smooth && !reducedMotion.matches ? 'smooth' : 'auto',
          // Leave room for layout shifts as nearby equations render during the jump.
          block: highlight.classList.contains('block-math-wrapper') ? 'center' : 'start'
        });

        const prevTimer = timers.get(highlight);
        if (prevTimer) window.clearTimeout(prevTimer);
        highlight.classList.remove('block-target-flash');
        void highlight.offsetWidth;
        highlight.classList.add('block-target-flash');
        const clear = () => {
          highlight.classList.remove('block-target-flash');
          timers.delete(highlight);
        };
        highlight.addEventListener('animationend', clear, { once: true });
        timers.set(highlight, window.setTimeout(clear, 2400));
        return true;
      }

      container.addEventListener('click', (event) => {
        const link = event.target.closest('a[href]');
        if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        const href = link.getAttribute('href');
        if (!href) return;
        let url;
        try {
          url = new URL(href, location.href);
        } catch {
          return;
        }
        if (url.origin !== location.origin || url.pathname !== location.pathname) {
          return;
        }
        const id = parseBlockId(url.hash);
        if (!id) return;
        const normalizedHash = '#' + id;
        if (!focusBlock(normalizedHash, true)) return;
        event.preventDefault();
        if (location.hash !== normalizedHash) {
          history.pushState(null, '', normalizedHash);
        }
      });

      window.addEventListener('hashchange', () => {
        const nextId = parseBlockId(location.hash);
        if (!nextId) return;
        if (location.hash !== '#' + nextId) {
          history.replaceState(null, '', '#' + nextId);
        }
        focusBlock('#' + nextId, true);
      });

      const initialId = parseBlockId(location.hash);
      if (initialId) {
        if (location.hash !== '#' + initialId) {
          history.replaceState(null, '', '#' + initialId);
        }
        requestAnimationFrame(() => focusBlock('#' + initialId, false));
      }
    }

    enhanceCodeBlocks();
    initToc();
    const content = document.querySelector('#post-content');
    initBlockLinks(content);
    content.querySelectorAll('h2[id], h3[id], h4[id]').forEach(heading => {
      const button = document.createElement('button');
      button.className = 'section-link';
      button.setAttribute('aria-label', article.dataset.section);
      button.textContent = '#';
      button.onclick = async () => {
        const url = new URL(location.href);
        url.hash = heading.id;
        history.replaceState(null, '', url.hash);
        await navigator.clipboard.writeText(url.href);
        button.classList.add('copied');
        button.textContent = '✓';
        setTimeout(() => {
          button.textContent = '#';
          button.classList.remove('copied');
        }, 1500);
      };
      heading.append(button);
    });
})();
