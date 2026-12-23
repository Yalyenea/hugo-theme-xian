// Good Rag runtime for responsive English/Latin and CJK paragraphs.
// Preserves original copy and inline markup (links, emphasis, code) while
// choosing whole-paragraph breaks and subtle per-line tracking/word-spacing
// within Good Rag's limits (+-20/1000 em tracking, +-20% word spacing).
(() => {
  const TRACK_LIMIT = 20; // 1/1000 em
  const SPACE_LIMIT = 20; // % of word space
  const SAFETY = 0.4;
  const EYE = { dent: 8, space: 16, jump: 20, strong: 25, prep: 5, medium: 1, name: 4 };
  const INWORD = 400;
  const COMPOUND = 200;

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
  const WORD_RE = /[^ \t\n\r\f\v\u1680\u2000-\u2006\u2008-\u200a\u205f]+/g;

  // CJK + fullwidth scripts, kinsoku punctuation, and Chinese/Japanese word-gluing rules
  // ported from Good Rag 0.4.3.
  const CJ_RE = /[\u2e80-\u2fdf\u3000-\u30ff\u3100-\u312f\u31a0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef\u{20000}-\u{3ffff}]/u;
  const NOSTART_RE = /[\p{M}\p{Cf}\p{Pe}\p{Pf}!%,.:;?\u00b7\u2010-\u2014\u2025\u2026\u2030\u2103\u3001\u3002\u3005\u301c\u303b\u3041\u3043\u3045\u3047\u3049\u3063\u3083\u3085\u3087\u308e\u3095\u3096\u309b-\u309e\u30a1\u30a3\u30a5\u30a7\u30a9\u30c3\u30e3\u30e5\u30e7\u30ee\u30f5\u30f6\u30fb-\u30fe\u31f0-\u31ff\uff01\uff05\uff0c\uff0e\uff1a\uff1b\uff1f\uff5e\uff61\uff64\uff65]/u;
  const NOEND_RE = /[\p{Ps}\p{Pi}$#\u00a3\u00a5\uff04\uffe5\uffe1]/u;
  // Function words that lean forward onto the following word or trail the preceding word.
  const LEANS_RE = /[\u4e0d\u6ca1\u6c92\u5f88\u6700\u66f4\u6bcf\u7b2c\u8fd9\u9019\u90a3]/;
  const TRAILS_RE = /[\u7684\u4e86\u5730\u5f97\u7740\u8457\u5417\u55ce\u5462\u5427\u4eec\u5011]/;
  const KANA_RE = /[\u30a1-\u30fa\u30fc]{2}|\u307e[\u3059\u305b\u3057]|\u3067[\u3059\u3057]|\u305b\u3093|\u3057\u305f/;
  const CLAUSE_PUNCT_RE = /[。！？，、；：]/;
  const ATOM_FREE = '\uE000'; // inline atom that can break on either side (e.g. code, img)
  const ATOM_ATTACHED = '\uE001'; // inline atom attached to preceding char (e.g. sup footnote)

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let lastWidths = new WeakMap();
  const calibrationCache = new Map();
  const segmenters = new Map();

  function countLetters(s) {
    return Array.from(s.replace(/[\p{M}\p{Cf}]/gu, '')).length;
  }

  function countNonPunct(s) {
    return Array.from(s.replace(/[\p{P}\p{S}\s]/gu, '')).length;
  }

  function langOf(el) {
    const host = el && el.closest && el.closest('[lang]');
    return host ? (host.getAttribute('lang') || '').toLowerCase().split('-')[0] : '';
  }

  function wordEnds(text, lang) {
    if (typeof Intl === 'undefined' || !Intl.Segmenter) return null;
    const key = lang === 'ja' || (!lang && /[\u3040-\u30ff]/.test(text)) ? 'ja' : 'zh';
    let seg = segmenters.get(key);
    if (!seg) {
      try {
        seg = new Intl.Segmenter(key, { granularity: 'word' });
      } catch {
        seg = new Intl.Segmenter(undefined, { granularity: 'word' });
      }
      segmenters.set(key, seg);
    }
    const at = Object.create(null);
    for (const part of seg.segment(text)) at[part.index] = true;
    return at;
  }

  // Approximate word count where ~2 CJK characters equal one English word.
  function wordCount(text) {
    const matches = text.match(WORD_RE);
    if (!matches) return 0;
    let total = 0;
    for (let i = 0; i < matches.length; i++) {
      const w = matches[i];
      total += CJ_RE.test(w) ? Math.max(1, Math.round(countLetters(w) / 2)) : 1;
    }
    return total;
  }

  // Break joints inside a single non-whitespace run:
  // [offset, kind] where kind is:
  //   1 = CJK word boundary (free), 2 = inside CJK word / leaning / trailing (INWORD),
  //   3 = compound hyphen, 4 = short-stub compound hyphen.
  function runJoints(text, lang) {
    const cuts = new Map();

    // Allow breaking hyphenated Latin compounds (e.g. post-training) only when needed.
    const hyRe = /\p{L}[-\u2010](?=\p{L})/gu;
    let m;
    while ((m = hyRe.exec(text))) {
      const cut = m.index + m[0].length;
      const leftLen = text.slice(0, cut).replace(/\P{L}/gu, '').length;
      const rightLen = (/^\p{L}*/u.exec(text.slice(cut)) || [''])[0].length;
      cuts.set(cut, Math.min(leftLen, rightLen) < 3 ? 4 : 3);
    }

    if (CJ_RE.test(text)) {
      const ends = wordEnds(text, lang);
      const chars = Array.from(text);
      let off = 0;
      for (let i = 1; i < chars.length; i++) {
        const p = chars[i - 1];
        const q = chars[i];
        off += p.length;
        if (q === ATOM_ATTACHED) continue;
        if (NOSTART_RE.test(q) || NOEND_RE.test(p) || /[\u200d\u2060\u00a0\u202f\ufeff]/.test(p + q)) continue;
        const pCj = CJ_RE.test(p);
        const qCj = CJ_RE.test(q);
        const atomEdge = (p === ATOM_FREE && qCj) || (q === ATOM_FREE && pCj) || (p === ATOM_ATTACHED && qCj);
        if (!pCj && !qCj && !atomEdge) continue;
        if (cuts.has(off)) continue;

        let kind = 1;
        // Breaking right after fullwidth clause punctuation is always a valid boundary,
        // even between Latin tokens (e.g. "Dreamer：actor").
        if (!CLAUSE_PUNCT_RE.test(p)) {
          if (
            /\d/.test(p) ||
            (ends && !ends[off]) ||
            LEANS_RE.test(p) ||
            TRAILS_RE.test(q) ||
            KANA_RE.test(p + q) ||
            // Avoid stranding one character at line end right after Chinese punctuation.
            (i >= 2 && CLAUSE_PUNCT_RE.test(chars[i - 2]))
          ) {
            kind = 2;
          }
        }
        cuts.set(off, kind);
      }
    }

    if (!cuts.size) return [];
    return Array.from(cuts.entries()).sort((a, b) => a[0] - b[0]);
  }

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
    const wLast = Array.from(w).pop() || '';
    const nxFirst = Array.from(nx)[0] || '';
    if (isDash(nx) || NOSTART_RE.test(nxFirst) || NOEND_RE.test(wLast)) return EYE.strong;
    if (LEANS_RE.test(wLast) || TRAILS_RE.test(nxFirst)) return EYE.strong;
    const c = cleanWord(w);
    const hasPunct = /[,;:.!?。，、；：！？]$/.test(c);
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

  // Inline atoms (icons, footnotes, spaceless inline code) keep their exact DOM box
  // width and are never split internally.
  function atomType(node) {
    if (node.nodeType !== 1) return '';
    const tag = node.tagName;
    if (node.classList.contains('math-inline')) return ATOM_FREE;
    if (tag === 'SUP') return ATOM_ATTACHED;
    if (tag === 'SVG' || tag === 'IMG' || tag === 'PICTURE' || tag === 'MATH') return ATOM_FREE;
    if (tag === 'CODE' && !/\s/.test(node.textContent || '')) return ATOM_FREE;
    return '';
  }

  function isInlineAtom(node) {
    return atomType(node) !== '';
  }

  function isOutOfFlow(node) {
    const cs = getComputedStyle(node);
    return cs.display === 'none' || cs.position === 'absolute' || cs.position === 'fixed';
  }

  // Count an equation once, without walking KaTeX's MathML and visible glyphs.
  function* inlineNodes(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === 3) yield node;
      else if (node.nodeType === 1) {
        if (node.classList.contains('math-inline')) yield node;
        else yield* inlineNodes(node);
      }
    }
  }

  function isCandidate(el) {
    if (!el.isConnected) return false;
    if (el.closest('pre, table, nav, .toc, .profile, .katex-display')) return false;
    // Skip list items that contain nested blocks or explicit hard breaks.
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (BLOCK_RE.test(c.tagName) || c.classList.contains('katex-display')) return false;
    }
    if (el.querySelector('br:not(.rag-br), .math-block, .katex:not(.math-inline *)')) return false;
    const raw = el.querySelector('.math-inline')
      ? Array.from(inlineNodes(el), node => node.data ?? ATOM_FREE).join('')
      : el.textContent;
    if (!raw) return false;
    const wc = wordCount(raw);
    return wc >= 8 && wc <= 600;
  }

  function shouldRag(el) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cs.textAlign === 'center' || cs.textAlign === 'justify') return false;
    if (cs.whiteSpace && /^(nowrap|pre)$/.test(cs.whiteSpace)) return false;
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
    return text => (ctx.measureText(text).width + lsExtra * countLetters(text) +
      (ws ? ws * (text.match(/ /g) || []).length : 0)) * k;
  }

  // Calibrate canvas metrics against actual DOM rendering (cached per font/script key
  // so CJK fallback faces and Latin faces each get accurate scaling without per-paragraph probes).
  function calibrate(el, cs, hasCjk) {
    const key = `${fontSpec(cs)}|${cs.letterSpacing}|${cs.wordSpacing}|${hasCjk ? 1 : 0}`;
    if (calibrationCache.has(key)) return calibrationCache.get(key);
    const sample = hasCjk
      ? '本文先从标量情形出发，推导高斯分布均值与方差的估计公式，1999。'
      : 'The quick brown fox jumps over a lazy dog, 1999.';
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

  function inlineEdgeExtra(cs, side) {
    return (parseFloat(cs[`padding${side}`]) || 0) +
      (parseFloat(cs[`border${side}Width`]) || 0) +
      (parseFloat(cs[`margin${side}`]) || 0);
  }

  // Walk the live DOM into runs split by whitespace, then subdivide CJK/compound runs
  // at valid break joints while keeping exact DOM insertion anchors.
  function collectTokens(el, baseCs, k, lang) {
    const runs = [];
    const spaceBreaks = []; // break point after run r (whitespace)
    let cur = null;

    function ensureRun() {
      if (!cur) {
        cur = { text: '', segs: [] };
        runs.push(cur);
      }
      return cur;
    }

    function walk(parent, isRoot) {
      let extraL = 0;
      let extraR = 0;
      if (!isRoot) {
        const pcs = getComputedStyle(parent);
        extraL = inlineEdgeExtra(pcs, 'Left');
        extraR = inlineEdgeExtra(pcs, 'Right');
      }
      let firstSeg = null;
      let lastSeg = null;

      function trackSeg(seg) {
        if (!firstSeg) firstSeg = seg;
        lastSeg = seg;
      }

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
                spaceBreaks[runs.length - 1] = { kind: 'space', node: n, start: spaceStart, end: i };
                cur = null;
              }
            } else {
              const start = i;
              while (i < data.length && data[i] !== ' ' && data[i] !== '\t' && data[i] !== '\n' && data[i] !== '\r') i++;
              const slice = data.slice(start, i);
              const run = ensureRun();
              const seg = {
                type: 'text',
                node: n,
                start,
                end: i,
                text: slice,
                measure,
                runStart: run.text.length,
                runEnd: run.text.length + slice.length,
                padL: 0,
                padR: 0
              };
              run.text += slice;
              run.segs.push(seg);
              trackSeg(seg);
            }
          }
        } else if (n.nodeType === 1) {
          if (isOutOfFlow(n)) continue;
          const aType = atomType(n);
          if (aType) {
            const rect = n.getBoundingClientRect();
            const cs = getComputedStyle(n);
            const w = rect.width + (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);
            const run = ensureRun();
            const seg = {
              type: 'atom',
              node: n,
              width: w,
              chars: n.classList.contains('math-inline') ? 0 : 2,
              runStart: run.text.length,
              runEnd: run.text.length + 1,
              padL: 0,
              padR: 0
            };
            run.text += aType;
            run.segs.push(seg);
            trackSeg(seg);
          } else {
            const inner = walk(n, false);
            if (inner.first) trackSeg(inner.first);
            if (inner.last) lastSeg = inner.last;
          }
        }
      }

      if (extraL && firstSeg) firstSeg.padL += extraL;
      if (extraR && lastSeg) lastSeg.padR += extraR;
      return { first: firstSeg, last: lastSeg };
    }

    walk(el, true);

    const spaceW = measurer(baseCs, k)(' ');
    const tokens = [];
    const breakPoints = [];
    const gl = [];
    const spaces = [];
    let hasCjk = false;

    function makeBareBreak(run, off) {
      for (let s = 0; s < run.segs.length; s++) {
        const seg = run.segs[s];
        if (off > seg.runStart && off < seg.runEnd && seg.type === 'text') {
          return { kind: 'bare-split', node: seg.node, offset: seg.start + (off - seg.runStart) };
        }
        if (off === seg.runEnd && s + 1 < run.segs.length) {
          return { kind: 'bare-between', prev: seg, next: run.segs[s + 1] };
        }
      }
      return null;
    }

    for (let r = 0; r < runs.length; r++) {
      const run = runs[r];
      if (CJ_RE.test(run.text)) hasCjk = true;
      const joints = runJoints(run.text, lang);
      let prevOff = 0;

      for (let j = 0; j <= joints.length; j++) {
        const endOff = j < joints.length ? joints[j][0] : run.text.length;
        const kind = j < joints.length ? joints[j][1] : 0;
        const piece = run.text.slice(prevOff, endOff);
        let width = 0;
        let chars = 0;

        for (let s = 0; s < run.segs.length; s++) {
          const seg = run.segs[s];
          if (seg.runEnd <= prevOff) continue;
          if (seg.runStart >= endOff) break;
          if (seg.type === 'atom') {
            width += seg.width + seg.padL + seg.padR;
            chars += seg.chars;
          } else {
            const a = Math.max(prevOff, seg.runStart);
            const b = Math.min(endOff, seg.runEnd);
            const slice = seg.text.slice(a - seg.runStart, b - seg.runStart);
            width += seg.measure(slice);
            if (a === seg.runStart) width += seg.padL;
            if (b === seg.runEnd) width += seg.padR;
            chars += countLetters(slice);
          }
        }

        const idx = tokens.length;
        tokens.push({
          text: piece,
          width,
          chars,
          nonPunct: countNonPunct(piece.replace(/[\uE000\uE001]/g, 'a'))
        });
        gl.push(kind);

        if (j < joints.length) {
          breakPoints[idx] = makeBareBreak(run, endOff);
          spaces.push(0);
        } else {
          breakPoints[idx] = spaceBreaks[r] || null;
          spaces.push(r < runs.length - 1 ? spaceW : 0);
        }
        prevOff = endOff;
      }
    }

    return { tokens, breakPoints, gl, spaces, hasCjk };
  }

  // Whole-paragraph DP solver matching Good Rag's meticulous preset with CJK rules.
  function solveEven(tokens, gl, spaces, hasCjk, measure, indent, em) {
    const n = tokens.length;
    if (n < 2) return null;

    const pw = new Array(n + 1).fill(0);
    const ps = new Array(n + 1).fill(0);
    const pc = new Array(n + 1).fill(0);
    const pg = new Array(n + 1).fill(0);
    const pnc = new Array(n + 1).fill(0);
    const words = new Array(n);
    for (let i = 0; i < n; i++) {
      words[i] = tokens[i].text;
      pw[i + 1] = pw[i] + tokens[i].width;
      ps[i + 1] = ps[i] + spaces[i];
      pc[i + 1] = pc[i] + tokens[i].chars;
      pg[i + 1] = pg[i] + (spaces[i] > 0 ? 1 : 0);
      pnc[i + 1] = pnc[i] + tokens[i].nonPunct;
    }

    const bonds = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) {
      if (gl[i] === 2) {
        bonds[i] = INWORD;
      } else if (gl[i] === 3) {
        bonds[i] = COMPOUND;
      } else if (gl[i] === 4) {
        bonds[i] = COMPOUND * 2;
      } else if (gl[i] === 1) {
        // Prefer breaking at fullwidth punctuation over mid-clause CJK word boundaries.
        const lastCh = Array.from(words[i]).pop() || '';
        bonds[i] = CLAUSE_PUNCT_RE.test(lastCh) ? 0 : 2;
      } else {
        bonds[i] = bondCost(words, i);
      }
    }

    const tLim = TRACK_LIMIT / 1000;
    const wLim = SPACE_LIMIT / 100;
    const room = measure - SAFETY;
    // In wide columns, 25% of a Chinese column is ~11 chars (~5 words); cap stub threshold
    // around 5.5 em so full-width CJK paragraphs aren't pulled inward just to lengthen a valid 7-char end.
    const stubMin = hasCjk ? Math.min(0.25 * measure, 5.5 * em) : 0.25 * measure;
    const edgeWeight = hasCjk ? 4 : 1.5;

    function gapCost(d) {
      const over = Math.max(0, d - 4);
      return d * d + EYE.dent * over * over;
    }

    function isSingleUnit(a, b) {
      for (let i = a; i < b - 1; i++) {
        if (!(gl[i] > 2)) return false;
      }
      return true;
    }

    function evalLine(a, b, edge) {
      const W = a === 0 ? edge - indent : edge;
      const gaps = pg[b - 1] - pg[a];
      const last = b === n;
      const sp = ps[b - 1] - ps[a];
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

      const ws = gaps ? u * wLim * (sp / gaps) : 0;
      const ls = u * tLim * em;
      const Leff = L + gaps * ws + letters * ls;
      const t = (ls / em) * 50; // normalized to [-1, 1] on +-20/1000 em
      let cost = EYE.space * t * t + (last ? 0 : gapCost(((W - Leff) / measure) * 100)) + (b < n ? bonds[b - 1] : 0);
      if (last && n > 3) {
        const isCjkWidow = hasCjk && gaps === 0 && (pnc[b] - pnc[a]) <= 2;
        cost += (isSingleUnit(a, b) || isCjkWidow ? 9000 : 0) + (L < stubMin ? 60 : 0);
      }
      return { over: false, L, Leff, ws, ls, t, last, cost };
    }

    let best = null;
    for (let e = 0; e <= 8; e++) {
      // All remaining line costs are non-negative.
      const penalty = e * e * edgeWeight;
      if (best && penalty >= best.c) break;
      const edge = room - measure * e * 0.01;
      const at = Array.from({ length: n + 1 }, () => []);
      at[0].push({ c: 0, t: null, prev: null });

      for (let a = 0; a < n; a++) {
        if (!at[a].length) continue;
        for (let b = a + 1; b <= n; b++) {
          // Prune lines far too short to be chosen when the next piece also fits easily (keeps CJK fast).
          if (b < n && b + 1 < n && (pw[b + 1] - pw[a]) + (ps[b] - ps[a]) < edge * 0.55) continue;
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

  // Group text rects by vertical overlap so inline footnotes/code never look like extra lines.
  function visualLineCount(el) {
    const range = document.createRange();
    const lines = [];
    for (const node of inlineNodes(el)) {
      const isText = node.nodeType === 3;
      if (isText && !/\S/.test(node.data)) continue;
      if (node.parentElement.closest('sup')) continue;
      if (isText) range.selectNodeContents(node);
      const rects = isText ? range.getClientRects() : node.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const q = rects[i];
        if (q.width <= 0 || q.height <= 0) continue;
        let hit = false;
        for (let j = lines.length - 1; j >= 0; j--) {
          const l = lines[j];
          const over = Math.min(l.bottom, q.bottom) - Math.max(l.top, q.top);
          if (over >= Math.min(l.bottom - l.top, q.height) * 0.5) {
            if (q.height > l.bottom - l.top) lines[j] = { top: q.top, bottom: q.bottom };
            hit = true;
            break;
          }
        }
        if (!hit) lines.push({ top: q.top, bottom: q.bottom });
      }
    }
    return lines.length;
  }

  function insertBreak(el, bp) {
    if (!bp) return false;
    const br = document.createElement('br');
    br.className = 'rag-br';

    if (bp.kind === 'space') {
      if (!bp.node.parentNode) return false;
      br.dataset.space = bp.node.data.slice(bp.start, bp.end);
      const rest = bp.node.splitText(bp.start);
      rest.data = rest.data.slice(bp.end - bp.start);
      bp.node.parentNode.insertBefore(br, rest);
      return true;
    }

    if (bp.kind === 'bare-split') {
      if (!bp.node.parentNode) return false;
      const rest = bp.node.splitText(bp.offset);
      bp.node.parentNode.insertBefore(br, rest);
      return true;
    }

    if (bp.kind === 'bare-between') {
      const next = bp.next;
      if (!next.node.parentNode) return false;
      if (next.type === 'text' && next.start > 0) {
        const rest = next.node.splitText(next.start);
        next.node.parentNode.insertBefore(br, rest);
        return true;
      }
      // Hoist <br> outside inline wrappers (e.g. <a>, <mark>, <strong>) when breaking
      // right before the element starts.
      let anchor = next.node;
      while (
        !anchor.previousSibling &&
        anchor.parentNode &&
        anchor.parentNode !== el &&
        !anchor.parentNode.contains(bp.prev.node)
      ) {
        anchor = anchor.parentNode;
      }
      if (!anchor.parentNode) return false;
      anchor.parentNode.insertBefore(br, anchor);
      return true;
    }

    return false;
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
      // Never stretch the last line, but still apply tightening when it pulls a widow up.
      if (!f || (f.last && !f.ls && !f.ws)) continue;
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

    // Collect every line's inline atoms so line right-edges include trailing code/footnote boxes.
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
      for (let i = 0; i < fit.length; i++) {
        const spans = perLine[i];
        if (!spans || !spans.length) continue;
        let hi = -Infinity;
        let chars = 0;
        for (let j = 0; j < spans.length; j++) {
          const rs = spans[j].getClientRects();
          for (let q = 0; q < rs.length; q++) hi = Math.max(hi, rs[q].right);
          chars += countLetters(spans[j].textContent);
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

  // Undo only our edits. Recreating the subtree would detach lazy math slots
  // from the observers that render and release them.
  function restore(el) {
    for (const span of el.querySelectorAll('.rag-fit')) span.replaceWith(...span.childNodes);
    for (const br of el.querySelectorAll('.rag-br')) br.replaceWith(br.dataset.space || '');
    el.normalize();
    delete el.dataset.ragApplied;
  }

  function ragElement(el) {
    if (!shouldRag(el) || el.querySelector('.math-inline:empty')) return;
    if (el.dataset.ragApplied) restore(el);

    const cs = getComputedStyle(el);
    const measure = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    if (measure < 120) return;
    // Skip paragraphs that fit cleanly on a single line.
    if (visualLineCount(el) < 2) return;

    const em = parseFloat(cs.fontSize) || 16;
    const indent = parseFloat(cs.textIndent) || 0;
    const hasCjk = CJ_RE.test(el.textContent || '');
    const lang = langOf(el);
    const k = calibrate(el, cs, hasCjk);

    const SLACK = [1, 3, 6, 12, 20];
    for (let attempt = 0; attempt < SLACK.length; attempt++) {
      const { tokens, breakPoints, gl, spaces, hasCjk: tokenCjk } = collectTokens(el, cs, k, lang);
      const plan = solveEven(tokens, gl, spaces, hasCjk || tokenCjk, measure - SLACK[attempt], indent, em);
      if (!plan || (!plan.breaks.length && !plan.fit[0].ls && !plan.fit[0].ws)) return;

      // Insert <br class="rag-br"> from last break to first so earlier text nodes stay intact.
      let ok = true;
      for (let i = plan.breaks.length - 1; i >= 0; i--) {
        if (!insertBreak(el, breakPoints[plan.breaks[i]])) {
          ok = false;
          break;
        }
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

  // Only direct slot changes matter. A paragraph can become visible before
  // all of its equations have been rendered at their actual widths.
  const mathChanges = new MutationObserver(entries => {
    for (const { target, addedNodes } of entries) {
      if (!addedNodes.length) continue;
      const el = target.closest(SELECTOR);
      lastWidths.delete(el);
      if (nearby.has(el)) enqueue(el);
    }
  });

  const sizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const width = target.clientWidth;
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

  function start() {
    const candidates = Array.from(document.querySelectorAll(SELECTOR)).filter(isCandidate);
    if (!candidates.length) return;
    // IntersectionObserver runs after paint. Fit the first viewport now and
    // let the observers handle the rest of the document and later resizes.
    const visible = candidates.filter(el => {
      const rect = el.getBoundingClientRect();
      return rect.bottom > 0 && rect.top < innerHeight;
    });
    for (const el of visible) {
      lastWidths.set(el, el.clientWidth);
      ragElement(el);
    }
    for (const el of candidates) {
      visibility.observe(el);
      for (const slot of el.querySelectorAll('.math-inline')) {
        mathChanges.observe(slot, { childList: true });
      }
    }
    window.addEventListener('scroll', deferDuringInteraction, { passive: true });
    window.addEventListener('resize', deferDuringInteraction);
    document.fonts.addEventListener('loadingdone', ({ fontfaces }) => {
      const mathOnly = fontfaces.every(face => face.family.startsWith('KaTeX_'));
      if (!mathOnly) calibrationCache.clear();
      lastWidths = new WeakMap();
      for (const el of nearby) {
        if (!mathOnly || el.querySelector('.math-inline')) enqueue(el);
      }
    });
  }

  start();
})();
