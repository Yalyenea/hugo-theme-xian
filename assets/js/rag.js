// Good Rag runtime for responsive English/Latin paragraphs.
// Preserves original copy and inline markup (links, emphasis, code) while
// choosing whole-paragraph breaks and subtle per-line tracking/word-spacing
// within Good Rag's limits (+-20/1000 em tracking, +-20% word spacing).
(() => {
  const TRACK_LIMIT = 20; // 1/1000 em
  const SPACE_LIMIT = 20; // % of word space
  const SAFETY = 0.4;
  const EYE = { dent: 8, space: 16, jump: 20, strong: 25, prep: 5, medium: 1, name: 4 };

  const STRONG_AFTER = new Set([
    'a', 'an', 'the', 'this', 'these', 'those', 'every', 'each', 'no',
    'mr', 'mrs', 'ms', 'dr', 'st', 'mt', 'vs', 'p', 'pp', 'no.', 'fig'
  ]);
  const PREP_AFTER = new Set([
    'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'into',
    'onto', 'upon', 'about', 'over', 'under', 'than', 'via', 'per', 'like',
    'my', 'your', 'his', 'her', 'its', 'our', 'their'
  ]);
  const MEDIUM_AFTER = new Set([
    'and', 'or', 'but', 'nor', 'as', 'if', 'so', 'i', 'we', 'you', 'he',
    'she', 'it', 'they', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
    'not', 'very', 'more', 'most', 'such'
  ]);

  const SELECTOR = '.post-content p, .post-content li, .project p, .entry > span';
  const BLOCK_RE = /^(DIV|P|UL|OL|LI|PRE|TABLE|BLOCKQUOTE|H[1-6]|HR|FIGURE)$/;
  const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/g;
  const CJK_PUNCT_RE = /[。，、；：！？「」『』《》【】]/;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const originals = new WeakMap();
  let lastWidths = new WeakMap();
  const calibrationCache = new Map();

  function cleanWord(w) {
    return w.toLowerCase()
      .replace(/^[([\u2018\u201c"']+/, '')
      .replace(/[)\]\u2019\u201d"']+$/, '');
  }

  function isNumber(w) {
    return /^[($\u00a3\u20ac]?[0-9][0-9.,:/%]*$/.test(w);
  }

  function isCap(w) {
    return /^[\u2018\u201c"'(]?[A-Z]/.test(w);
  }

  function endsSentence(w) {
    return /[.!?][\u2019\u201d"')]*$/.test(w);
  }

  function isDash(w) {
    return /^[\u2013\u2014-]/.test(w);
  }

  function bondCost(words, i) {
    const w = words[i];
    const nx = words[i + 1];
    if (nx === undefined) return 0;
    // Do not break inside a glued phrase separated by an explicit non-breaking space.
    if (w.includes('\u00a0')) return 0;
    const c = cleanWord(w);
    const hasPunct = /[,;:.!?]$/.test(c);
    if (isDash(nx)) return EYE.strong;
    if (!hasPunct && STRONG_AFTER.has(c)) return EYE.strong;
    if (/^(mr|mrs|ms|dr|st|mt|no|p|pp|fig)\.$/.test(c)) return EYE.strong;
    if (isNumber(w) && !hasPunct) return EYE.strong;
    if (w.length === 1 && /[A-Za-z&]/.test(w)) return EYE.strong;
    if (!hasPunct && PREP_AFTER.has(c)) return EYE.prep;
    if (!hasPunct && MEDIUM_AFTER.has(c)) return EYE.medium;
    if (i > 0 && isCap(w) && isCap(nx) && !endsSentence(w) && !endsSentence(words[i - 1])) {
      return EYE.name;
    }
    return 0;
  }

  // Inline atoms (icons, spaceless inline code) keep their exact DOM box
  // width and are never split internally.
  function isInlineAtom(node) {
    if (node.nodeType !== 1) return false;
    const tag = node.tagName;
    if (tag === 'SVG' || tag === 'IMG' || tag === 'PICTURE' || tag === 'MATH') return true;
    if (tag === 'CODE' && !/\s/.test(node.textContent || '')) return true;
    return false;
  }

  function isOutOfFlow(node) {
    const cs = getComputedStyle(node);
    return cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed';
  }

  function isCandidate(el) {
    if (!el.isConnected) return false;
    if (el.closest('pre, table, nav, .toc, .profile, .katex-display')) return false;
    // Skip list items that contain nested blocks or explicit hard breaks.
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (BLOCK_RE.test(c.tagName) || c.classList.contains('katex-display')) return false;
    }
    // Keep lazy equation slots connected; these paragraphs use native pretty wrapping.
    if (el.querySelector('br:not(.rag-br), .math-inline, .math-block, .katex')) return false;
    const raw = (el.textContent || '').trim();
    if (!raw) return false;
    // Skip CJK prose before reading computed styles to avoid unnecessary style recalculation.
    if (CJK_PUNCT_RE.test(raw)) return false;
    const nonSpace = raw.replace(/\s+/g, '');
    const cjkMatches = nonSpace.match(CJK_RE);
    if (cjkMatches && (cjkMatches.length >= 4 || cjkMatches.length / nonSpace.length >= 0.1)) return false;
    const words = raw.split(/[ \t\r\n]+/).filter(Boolean);
    return words.length >= 8;
  }

  function shouldRag(el) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cs.textAlign === 'center' || cs.textAlign === 'justify') return false;
    return true;
  }

  function fontSpec(cs) {
    return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  }

  function measurer(cs, k) {
    ctx.font = fontSpec(cs);
    const ls = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls;
    const lsExtra = 'letterSpacing' in ctx ? 0 : (parseFloat(ls) || 0);
    const ws = cs.wordSpacing === 'normal' || cs.wordSpacing === '0px' ? 0 : parseFloat(cs.wordSpacing);
    return text => (ctx.measureText(text).width + lsExtra * text.length +
      (ws ? ws * (text.match(/ /g) || []).length : 0)) * k;
  }

  // Calibrate canvas metrics against actual DOM rendering (cached per font/spacing key
  // to avoid inserting a layout probe for every paragraph).
  function calibrate(el, cs) {
    const key = `${fontSpec(cs)}|${cs.letterSpacing}|${cs.wordSpacing}`;
    if (calibrationCache.has(key)) return calibrationCache.get(key);
    const sample = 'The quick brown fox jumps over a lazy dog, 1999.';
    const probe = document.createElement('span');
    probe.style.cssText = 'white-space:nowrap;position:absolute;visibility:hidden;left:0;top:0;pointer-events:none;';
    probe.textContent = sample;
    el.appendChild(probe);
    const domW = probe.getBoundingClientRect().width;
    el.removeChild(probe);
    const canvasW = measurer(cs, 1)(sample);
    const k = domW > 0 && canvasW > 0 ? domW / canvasW : 1;
    calibrationCache.set(key, k);
    return k;
  }

  // Walk the live DOM into whitespace-delimited tokens while recording exact break
  // locations (text node + character offset) and per-slice font widths.
  function collectTokens(el, baseCs, k) {
    const tokens = [];
    const breakPoints = []; // { node, offset } of the breakable space after token i
    let cur = null;

    function ensureToken() {
      if (!cur) {
        cur = { text: '', width: 0, chars: 0 };
        tokens.push(cur);
      }
      return cur;
    }

    function walk(parent) {
      for (let n = parent.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          const data = n.data;
          const measure = measurer(getComputedStyle(parent), k);
          let i = 0;
          while (i < data.length) {
            if (data[i] === ' ' || data[i] === '\t' || data[i] === '\n' || data[i] === '\r') {
              const spaceStart = i;
              while (i < data.length && (data[i] === ' ' || data[i] === '\t' || data[i] === '\n' || data[i] === '\r')) i++;
              if (cur) {
                breakPoints[tokens.length - 1] = { node: n, start: spaceStart, end: i };
                cur = null;
              }
            } else {
              const start = i;
              while (i < data.length && data[i] !== ' ' && data[i] !== '\t' && data[i] !== '\n' && data[i] !== '\r') i++;
              const slice = data.slice(start, i);
              const t = ensureToken();
              t.text += slice;
              t.width += measure(slice);
              t.chars += slice.length;
            }
          }
        } else if (n.nodeType === 1) {
          if (isOutOfFlow(n)) continue;
          if (isInlineAtom(n)) {
            const rect = n.getBoundingClientRect();
            const cs = getComputedStyle(n);
            const w = rect.width + (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);
            const t = ensureToken();
            t.text += '\uE000';
            t.width += w;
            t.chars += 2;
          } else {
            walk(n);
          }
        }
      }
    }

    walk(el);
    const spaceW = measurer(baseCs, k)(' ');
    return { tokens, breakPoints, spaceW };
  }

  // Whole-paragraph DP solver matching Good Rag's meticulous preset.
  function solveEven(tokens, spaceW, measure, indent, em) {
    const n = tokens.length;
    if (n < 2) return null;

    const pw = new Array(n + 1).fill(0);
    const pc = new Array(n + 1).fill(0);
    const words = new Array(n);
    for (let i = 0; i < n; i++) {
      words[i] = tokens[i].text;
      pw[i + 1] = pw[i] + tokens[i].width;
      pc[i + 1] = pc[i] + tokens[i].chars;
    }

    const bonds = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) bonds[i] = bondCost(words, i);

    const tLim = TRACK_LIMIT / 1000;
    const wLim = SPACE_LIMIT / 100;
    const room = measure - SAFETY;

    function gapCost(d) {
      const over = Math.max(0, d - 4);
      return d * d + EYE.dent * over * over;
    }

    function evalLine(a, b, edge) {
      const W = a === 0 ? edge - indent : edge;
      const gaps = b - a - 1;
      const last = b === n;
      const sp = gaps * spaceW;
      const L = (pw[b] - pw[a]) + sp;
      const letters = (pc[b] - pc[a]) + gaps;
      const reach = sp * wLim + letters * em * tLim;

      let u = 0;
      if (L > W) {
        u = reach > 0 ? -(L - W) / reach : -9;
        if (u < -1.0001) {
          return b - a === 1 ? { over: true, L, Leff: L, ws: 0, ls: 0, t: 0, last, cost: 400 } : null;
        }
      } else if (!last) {
        u = reach > 0 ? Math.min(1, (W - L) / reach) : 0;
      }

      const ws = gaps ? u * wLim * spaceW : 0;
      const ls = u * tLim * em;
      const Leff = L + gaps * ws + letters * ls;
      const t = (ls / em) * 50; // normalized to [-1, 1] on +-20/1000 em
      let cost = EYE.space * t * t + (last ? 0 : gapCost(((W - Leff) / measure) * 100)) + (b < n ? bonds[b - 1] : 0);
      if (last && n > 3) {
        cost += (b - a === 1 ? 9000 : 0) + (L < 0.25 * measure ? 60 : 0);
      }
      return { over: false, L, Leff, ws, ls, t, last, cost };
    }

    let best = null;
    for (let e = 0; e <= 8; e++) {
      // All remaining line costs are non-negative.
      const penalty = e * e * 1.5;
      if (best && penalty >= best.c) break;
      const edge = room - measure * e * 0.01;
      const at = Array.from({ length: n + 1 }, () => []);
      at[0].push({ c: 0, t: null, prev: null });

      for (let a = 0; a < n; a++) {
        if (!at[a].length) continue;
        for (let b = a + 1; b <= n; b++) {
          const q = evalLine(a, b, edge);
          if (!q) break;
          if (best && q.cost + penalty >= best.c) continue;
          let top = null;
          for (let i = 0; i < at[a].length; i++) {
            const s = at[a][i];
            const jump = s.t === null || q.last ? 0 : EYE.jump * (s.t - q.t) * (s.t - q.t);
            const c = s.c + q.cost + jump;
            if ((!best || c + penalty < best.c) && (!top || c < top.c)) top = { c, t: q.t, prev: s, a, b, q };
          }
          if (top) at[b].push(top);
        }
      }

      let done = null;
      for (let i = 0; i < at[n].length; i++) {
        if (!done || at[n][i].c < done.c) done = at[n][i];
      }
      if (done) {
        done.c += penalty;
        if (!best || done.c < best.c) best = done;
      }
    }

    if (!best) return null;
    const breaks = [];
    const fit = [];
    for (let x = best; x && x.prev; x = x.prev) {
      fit.unshift(x.q);
      if (x.b < n) breaks.unshift(x.b - 1);
    }
    return { breaks, fit, lineCount: fit.length };
  }

  function visualLineCount(el) {
    const range = document.createRange();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const mids = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!/\S/.test(node.data)) continue;
      range.selectNodeContents(node);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        if (rects[i].width <= 0) continue;
        const mid = (rects[i].top + rects[i].bottom) / 2;
        if (!mids.some((m) => Math.abs(m - mid) <= 10)) mids.push(mid);
      }
    }
    return mids.length;
  }

  function applyLineSpans(el, fit) {
    const runs = [];
    let line = 0;

    function walk(parent) {
      for (let n = parent.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 1) {
          if (n.classList.contains('rag-br')) { line++; continue; }
          if (isOutOfFlow(n) || isInlineAtom(n)) continue;
          walk(n);
        } else if (n.nodeType === 3 && /\S/.test(n.data)) {
          runs.push([n, line]);
        }
      }
    }
    walk(el);

    const perLine = [];
    const spacing = new Map();
    for (const [node] of runs) {
      if (spacing.has(node.parentNode)) continue;
      const cs = getComputedStyle(node.parentNode);
      spacing.set(node.parentNode, [parseFloat(cs.letterSpacing) || 0, parseFloat(cs.wordSpacing) || 0]);
    }
    for (const [textNode, lineIdx] of runs) {
      const f = fit[lineIdx];
      if (!f || f.last) continue;
      const [baseL, baseW] = spacing.get(textNode.parentNode);
      const span = document.createElement('span');
      span.className = 'rag-fit';
      span.style.letterSpacing = (baseL + f.ls).toFixed(3) + 'px';
      span.style.wordSpacing = (baseW + f.ws).toFixed(3) + 'px';
      span.__ls = baseL + f.ls;
      span.__base = baseL;
      textNode.parentNode.insertBefore(span, textNode);
      span.appendChild(textNode);
      (perLine[lineIdx] = perLine[lineIdx] || []).push(span);
    }
    return perLine;
  }

  // Measure every rendered line box and nudge tracking within +-20/1000 em until it
  // lands on the planned right edge.
  function correctLines(el, perLine, fit, em) {
    const box = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const left = box.left + (parseFloat(cs.paddingLeft) || 0);
    const lim = (TRACK_LIMIT / 1000) * em;

    // Collect every line's inline atoms so line right-edges include trailing math/code boxes.
    const lineAtoms = [];
    let line = 0;
    (function walk(parent) {
      for (let n = parent.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 1) continue;
        if (n.classList.contains('rag-br')) { line++; continue; }
        if (isOutOfFlow(n)) continue;
        if (isInlineAtom(n)) {
          (lineAtoms[line] = lineAtoms[line] || []).push(n);
        } else {
          walk(n);
        }
      }
    })(el);

    for (let pass = 0; pass < 3; pass++) {
      const updates = [];
      for (let i = 0; i < fit.length - 1; i++) {
        const spans = perLine[i];
        if (!spans || !spans.length) continue;
        let hi = -Infinity;
        let chars = 0;
        for (let j = 0; j < spans.length; j++) {
          const rs = spans[j].getClientRects();
          for (let q = 0; q < rs.length; q++) hi = Math.max(hi, rs[q].right);
          chars += spans[j].textContent.length;
        }
        const atoms = lineAtoms[i];
        if (atoms) {
          for (let j = 0; j < atoms.length; j++) {
            hi = Math.max(hi, atoms[j].getBoundingClientRect().right);
          }
        }
        if (!isFinite(hi) || !chars) continue;
        const actual = hi - left;
        const err = actual - fit[i].Leff;
        if (Math.abs(err) < 0.35) continue;
        for (let j = 0; j < spans.length; j++) {
          const nextLs = Math.max(
            spans[j].__base - lim,
            Math.min(spans[j].__base + lim, spans[j].__ls - err / chars)
          );
          spans[j].__ls = nextLs;
          updates.push(spans[j]);
        }
      }
      if (!updates.length) break;
      for (const span of updates) span.style.letterSpacing = span.__ls.toFixed(3) + 'px';
    }
  }

  function restore(el) {
    const orig = originals.get(el);
    if (orig !== undefined) {
      el.innerHTML = orig;
      delete el.dataset.ragApplied;
    }
  }

  function ragElement(el) {
    if (!shouldRag(el)) return;
    if (!originals.has(el)) {
      originals.set(el, el.innerHTML);
    } else if (el.dataset.ragApplied) {
      restore(el);
    }

    const cs = getComputedStyle(el);
    const measure = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    if (measure < 120) return;
    // Skip paragraphs that fit cleanly on a single line.
    if (visualLineCount(el) < 2) return;

    const em = parseFloat(cs.fontSize) || 16;
    const indent = parseFloat(cs.textIndent) || 0;
    const k = calibrate(el, cs);

    const SLACK = [1, 3, 6, 12];
    for (let attempt = 0; attempt < SLACK.length; attempt++) {
      const { tokens, breakPoints, spaceW } = collectTokens(el, cs, k);
      const plan = solveEven(tokens, spaceW, measure - SLACK[attempt], indent, em);
      if (!plan || plan.lineCount < 2) return;

      // Insert <br class="rag-br"> from last break to first so earlier text nodes stay intact.
      let ok = true;
      for (let i = plan.breaks.length - 1; i >= 0; i--) {
        const bp = breakPoints[plan.breaks[i]];
        if (!bp || !bp.node.parentNode) { ok = false; break; }
        const rest = bp.node.splitText(bp.start);
        rest.data = rest.data.slice(bp.end - bp.start);
        const br = document.createElement('br');
        br.className = 'rag-br';
        bp.node.parentNode.insertBefore(br, rest);
      }

      if (ok) {
        el.dataset.ragApplied = '1';
        const perLine = applyLineSpans(el, plan.fit);
        correctLines(el, perLine, plan.fit, em);
        if (visualLineCount(el) <= plan.lineCount) {
          return;
        }
      }
      restore(el);
    }
  }

  // Only measure nearby paragraphs. Resize and font events share a queue so
  // neither can cancel unfinished work from the initial pass.
  const nearby = new Set();
  const pending = new Set();
  let frame = 0;
  let settleTimer = 0;
  function schedule() {
    if (pending.size && !frame && !settleTimer) frame = requestAnimationFrame(processQueue);
  }

  function deferDuringInteraction() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = 0;
      schedule();
    }, 100);
  }

  function processQueue() {
    frame = 0;
    const deadline = performance.now() + 4;
    for (const el of pending) {
      pending.delete(el);
      ragElement(el);
      if (performance.now() >= deadline) break;
    }
    schedule();
  }

  function enqueue(el) {
    pending.add(el);
    schedule();
  }

  const sizes = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const width = contentRect.width;
      if (!width || lastWidths.get(target) === width) continue;
      lastWidths.set(target, width);
      enqueue(target);
    }
  });

  const visibility = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        nearby.add(target);
        sizes.observe(target);
      } else {
        nearby.delete(target);
        sizes.unobserve(target);
        if (pending.delete(target)) lastWidths.delete(target);
      }
    }
  }, { rootMargin: '600px 0px' });

  async function start() {
    if (document.activeViewTransition) await document.activeViewTransition.finished;
    await document.fonts.ready;
    const candidates = Array.from(document.querySelectorAll(SELECTOR)).filter(isCandidate);
    if (!candidates.length) return;
    for (const el of candidates) visibility.observe(el);
    window.addEventListener('scroll', deferDuringInteraction, { passive: true });
    window.addEventListener('resize', deferDuringInteraction);
    document.fonts.addEventListener('loadingdone', () => {
      calibrationCache.clear();
      lastWidths = new WeakMap();
      nearby.forEach(enqueue);
    });
  }

  if (document.readyState === 'complete') start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
