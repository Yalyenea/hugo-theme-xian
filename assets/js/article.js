(() => {
    const article = document.getElementById('article');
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

      function setOpen(open) {
        body.hidden = mq.matches && !open;
        toggle.setAttribute('aria-expanded', !body.hidden);
      }
      setOpen(false);
      mq.addEventListener('change', () => setOpen(false));
      toggle.onclick = () => setOpen(body.hidden);
      toc.addEventListener('click', (event) => {
        if (event.target.closest('a')) setOpen(false);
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

      const linkById = new Map();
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
        linkById.set(id, link);
        headings.push(heading);
      });

      if (!headings.length) {
        return;
      }

      function setActive(id) {
        links.forEach(function (link) {
          const active = linkById.get(id) === link;
          link.classList.toggle('is-active', active);
          if (active) {
            link.setAttribute('aria-current', 'location');
          } else {
            link.removeAttribute('aria-current');
          }
        });
      }

      function updateActive() {
        const activationLine = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1;
        let current = headings[0];
        for (const heading of headings) {
          if (heading.getBoundingClientRect().top > activationLine) {
            break;
          }
          current = heading;
        }
        // A short final section may never reach the activation line.
        if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
          current = headings[headings.length - 1];
        }
        setActive(current.id);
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
      window.addEventListener('resize', scheduleUpdate);
      window.addEventListener('hashchange', scheduleUpdate);
      new ResizeObserver(scheduleUpdate).observe(document.getElementById('post-content'));
      scheduleUpdate();
    }

    enhanceCodeBlocks();
    initToc();
    const content = document.querySelector('#post-content');
    content.querySelectorAll('h2[id], h3[id], h4[id]').forEach(heading => {
      const button = document.createElement('button');
      button.className = 'section-link';
      button.setAttribute('aria-label', article.dataset.section);
      button.textContent = '#';
      button.onclick = async () => {
        const url = new URL(location.href);
        url.hash = heading.id;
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
    const key = 'reading:' + location.pathname;
    const saved = Number(localStorage.getItem(key));
    const resume = document.querySelector('#resume');
    if (saved > 0 && !location.hash && !scrollY) {
      resume.hidden = false;
      resume.onclick = () => {
        resume.hidden = true;
        scrollTo(0, saved);
      };
    }
    window.addEventListener('pagehide', () => {
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 30) localStorage.removeItem(key);
      else if (scrollY > 200) localStorage.setItem(key, scrollY);
    });
})();
