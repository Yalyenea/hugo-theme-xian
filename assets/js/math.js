(function () {
  const DELIMITERS = [
    { left: '$$', right: '$$', display: true },
    { left: '$', right: '$', display: false },
    { left: '\\(', right: '\\)', display: false },
    { left: '\\[', right: '\\]', display: true }
  ];

  const IGNORED_TAGS = new Set([
    'SCRIPT', 'NOSCRIPT', 'STYLE', 'TEXTAREA', 'PRE', 'CODE', 'OPTION'
  ]);

  const OUTER_ENV_RE = /^(\s*)\\begin\{(align|gather|equation|flalign|alignat)(\*?)\}([\s\S]*?)\\end\{\2\3\}(\s*)$/;
  const LABEL_RE = /\\label\{([^}]+)\}/g;

  function isEscaped(str, index) {
    let slashes = 0;
    for (let i = index - 1; i >= 0 && str[i] === '\\'; i -= 1) {
      slashes += 1;
    }
    return slashes % 2 === 1;
  }

  function findClosing(str, start, right) {
    let i = start;
    while (i < str.length) {
      const idx = str.indexOf(right, i);
      if (idx === -1) return -1;
      if (right === '$' && str[idx + 1] === '$') {
        i = idx + 2;
        continue;
      }
      if (!isEscaped(str, idx)) return idx;
      i = idx + 1;
    }
    return -1;
  }

  // Split a text node into plain text and KaTeX math segments without touching escaped dollars.
  function splitMathSegments(text) {
    const segments = [];
    let cursor = 0;
    let i = 0;

    while (i < text.length) {
      let left = null;
      let right = null;
      let display = false;

      if (text.startsWith('$$', i) && !isEscaped(text, i)) {
        left = '$$';
        right = '$$';
        display = true;
      } else if (text.startsWith('\\[', i) && !isEscaped(text, i)) {
        left = '\\[';
        right = '\\]';
        display = true;
      } else if (text.startsWith('\\(', i) && !isEscaped(text, i)) {
        left = '\\(';
        right = '\\)';
        display = false;
      } else if (text[i] === '$' && !isEscaped(text, i)) {
        left = '$';
        right = '$';
        display = false;
      }

      if (!left) {
        i += 1;
        continue;
      }

      const end = findClosing(text, i + left.length, right);
      if (end === -1) {
        i += left.length;
        continue;
      }

      if (i > cursor) {
        segments.push({ type: 'text', value: text.slice(cursor, i) });
      }
      segments.push({
        type: 'math',
        left,
        right,
        display,
        body: text.slice(i + left.length, end)
      });
      cursor = end + right.length;
      i = cursor;
    }

    if (cursor < text.length) {
      segments.push({ type: 'text', value: text.slice(cursor) });
    }
    return segments;
  }

  function findBalancedGroup(str, openIndex) {
    if (str[openIndex] !== '{') return null;
    let depth = 0;
    for (let i = openIndex; i < str.length; i += 1) {
      if (str[i] === '{' && !isEscaped(str, i)) {
        depth += 1;
      } else if (str[i] === '}' && !isEscaped(str, i)) {
        depth -= 1;
        if (depth === 0) {
          return { content: str.slice(openIndex + 1, i), end: i };
        }
      }
    }
    return null;
  }

  function findExplicitTag(row) {
    const re = /\\tag(\*?)\s*\{/g;
    let match;
    while ((match = re.exec(row)) !== null) {
      if (isEscaped(row, match.index)) continue;
      const openIndex = match.index + match[0].length - 1;
      const group = findBalancedGroup(row, openIndex);
      if (!group) continue;
      return {
        start: match.index,
        end: group.end + 1,
        starred: match[1] === '*',
        content: group.content
      };
    }
    return null;
  }

  // Split environment body on top-level \\ so nested matrix/cases/aligned blocks stay intact.
  function splitTopLevelRows(body) {
    const parts = [];
    let depth = 0;
    let start = 0;
    let i = 0;

    while (i < body.length) {
      if (body.startsWith('\\begin{', i) && !isEscaped(body, i)) {
        const close = body.indexOf('}', i + 7);
        if (close !== -1) {
          depth += 1;
          i = close + 1;
          continue;
        }
      } else if (body.startsWith('\\end{', i) && !isEscaped(body, i)) {
        const close = body.indexOf('}', i + 5);
        if (close !== -1) {
          depth = Math.max(depth - 1, 0);
          i = close + 1;
          continue;
        }
      } else if (depth === 0 && body.startsWith('\\\\', i) && !isEscaped(body, i)) {
        let sepEnd = i + 2;
        if (body[sepEnd] === '*') sepEnd += 1;
        const opt = body.slice(sepEnd).match(/^\s*\[[^\]]*\]/);
        if (opt) sepEnd += opt[0].length;
        parts.push({ row: body.slice(start, i), sep: body.slice(i, sepEnd) });
        start = sepEnd;
        i = sepEnd;
        continue;
      }
      i += 1;
    }

    parts.push({ row: body.slice(start), sep: '' });
    return parts;
  }

  function makeAnchorId(label, usedIds) {
    const slug = label.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
    let id = 'eq-' + slug;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = 'eq-' + slug + '-' + suffix;
      suffix += 1;
    }
    usedIds.add(id);
    return id;
  }

  function collectMathNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        let el = node.parentElement;
        while (el && el !== root) {
          if (IGNORED_TAGS.has(el.tagName) || el.classList.contains('katex') || el.classList.contains('pseudocode-block')) {
            return NodeFilter.FILTER_REJECT;
          }
          el = el.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const records = [];
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue || '';
      if (!/[$\\]/.test(value)) continue;
      const segments = splitMathSegments(value);
      if (segments.some(function (seg) { return seg.type === 'math'; })) {
        records.push({ node, segments });
      }
    }
    return records;
  }

  function processLabeledMath(article) {
    const records = collectMathNodes(article);
    const labels = new Map();
    const usedIds = new Set();
    let counter = 0;

    function transformRow(row) {
      const names = [];
      const stripped = row.replace(LABEL_RE, function (_, rawName) {
        const name = rawName.trim();
        if (name) names.push(name);
        return '';
      });

      if (!names.length) return row;

      const id = makeAnchorId(names[0], usedIds);
      const explicitTag = findExplicitTag(stripped);
      let refText;
      let eqrefText;
      let result;

      if (explicitTag) {
        refText = explicitTag.content;
        eqrefText = explicitTag.starred ? explicitTag.content : '(' + explicitTag.content + ')';
        const wrappedTag = '\\tag' + (explicitTag.starred ? '*' : '') + '{\\htmlId{' + id + '}{' + explicitTag.content + '}}';
        result = stripped.slice(0, explicitTag.start) + wrappedTag + stripped.slice(explicitTag.end);
      } else {
        counter += 1;
        refText = String(counter);
        eqrefText = '(' + counter + ')';
        result = stripped + ' \\tag{\\htmlId{' + id + '}{' + counter + '}}';
      }

      names.forEach(function (name) {
        if (!labels.has(name)) {
          labels.set(name, { id, refText, eqrefText });
        }
      });

      return result;
    }

    // Pass 1: suppress default auto-numbering in AMS environments and number labeled rows in order.
    records.forEach(function (record) {
      const inQuote = Boolean(record.node.parentElement && record.node.parentElement.closest('blockquote, .callout'));
      record.segments.forEach(function (seg) {
        if (seg.type !== 'math' || !seg.display) return;
        if (inQuote) {
          // Goldmark keeps blockquote `>` prefixes on continuation lines of multiline display math.
          seg.body = seg.body.replace(/^[ \t]*(?:>[ \t]?)+/gm, '');
        }
        const envMatch = seg.body.match(OUTER_ENV_RE);
        if (envMatch) {
          const lead = envMatch[1];
          const env = envMatch[2];
          const inner = envMatch[4];
          const trail = envMatch[5];
          const parts = splitTopLevelRows(inner);
          const rebuilt = parts.map(function (part) {
            return transformRow(part.row) + part.sep;
          }).join('');
          seg.body = lead + '\\begin{' + env + '*}' + rebuilt + '\\end{' + env + '*}' + trail;
        } else {
          seg.body = transformRow(seg.body);
        }
      });
    });

    // Pass 2: rewrite \eqref and \ref into clickable anchor links (supports forward references).
    records.forEach(function (record) {
      let changed = false;
      const nextText = record.segments.map(function (seg) {
        if (seg.type !== 'math') return seg.value;
        const updatedBody = seg.body.replace(/\\(eq)?ref\{([^}]+)\}/g, function (full, isEq, rawName) {
          const entry = labels.get(rawName.trim());
          if (!entry) return full;
          return '\\href{#' + entry.id + '}{\\text{' + (isEq ? entry.eqrefText : entry.refText) + '}}';
        });
        const rebuilt = seg.left + updatedBody + seg.right;
        if (rebuilt !== seg.left + seg.body + seg.right) {
          changed = true;
        }
        return rebuilt;
      }).join('');

      if (changed || nextText !== record.node.nodeValue) {
        record.node.nodeValue = nextText;
      }
    });
    return labels.size > 0;
  }

  document.addEventListener('DOMContentLoaded', function () {
    const article = document.getElementById('article');
    if (!article || typeof renderMathInElement !== 'function') {
      return;
    }

    const hasLabels = processLabeledMath(article);

    renderMathInElement(article, {
      delimiters: DELIMITERS,
      throwOnError: false,
      trust: hasLabels
        ? function (context) {
            if (context.command === '\\htmlId') {
              return /^eq-/.test(context.id || '');
            }
            if (context.command === '\\href') {
              return /^#eq-/.test(context.url || '');
            }
            return false;
          }
        : false
    });

    if (hasLabels) {
      article.querySelectorAll('[id^="eq-"]').forEach(function (anchor) {
        anchor.style.scrollMarginTop = 'var(--anchor-offset)';
      });
    }
  });
})();
