// Good Rag line breaking for Latin and CJK text. All widths are in CSS pixels.
export const TRACK_LIMIT = 20; // 1/1000 em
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
export const ATOM_FREE = '\uE000'; // inline atom that can break on either side (e.g. code, img)
export const ATOM_ATTACHED = '\uE001'; // inline atom attached to preceding char (e.g. sup footnote)

const segmenters = new Map();

export function countLetters(s) {
  return Array.from(s.replace(/[\p{M}\p{Cf}]/gu, '')).length;
}

function countNonPunct(s) {
  return Array.from(s.replace(/[\p{P}\p{S}\s]/gu, '')).length;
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
export function wordCount(text) {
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
export function runJoints(text, lang) {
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

// Whole-paragraph DP solver matching Good Rag's meticulous preset with CJK rules.
export function solveEven(tokens, measure, indent, em) {
  const n = tokens.length;
  if (n < 2) return null;

  // Prefix sums give each candidate line's natural width and spacing budget
  // without walking its words again.
  const hasCjk = tokens.some(token => CJ_RE.test(token.text));
  const widthSum = new Array(n + 1).fill(0);
  const spaceSum = new Array(n + 1).fill(0);
  const letterSum = new Array(n + 1).fill(0);
  const gapSum = new Array(n + 1).fill(0);
  const inkSum = new Array(n + 1).fill(0);
  const words = new Array(n);
  for (let i = 0; i < n; i++) {
    words[i] = tokens[i].text;
    widthSum[i + 1] = widthSum[i] + tokens[i].width;
    spaceSum[i + 1] = spaceSum[i] + tokens[i].space;
    letterSum[i + 1] = letterSum[i] + tokens[i].chars;
    gapSum[i + 1] = gapSum[i] + (tokens[i].space > 0 ? 1 : 0);
    inkSum[i + 1] = inkSum[i] + countNonPunct(tokens[i].text.replace(/[\uE000\uE001]/g, 'a'));
  }

  const bonds = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) {
    if (tokens[i].joint === 2) {
      bonds[i] = INWORD;
    } else if (tokens[i].joint === 3) {
      bonds[i] = COMPOUND;
    } else if (tokens[i].joint === 4) {
      bonds[i] = COMPOUND * 2;
    } else if (tokens[i].joint === 1) {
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
      if (tokens[i].joint <= 2) return false;
    }
    return true;
  }

  // Giving a single final word the cost of a whole empty line lets the
  // preceding line end early when an unbreakable formula leaves little room.
  const widowCost = gapCost(100);

  function evalLine(a, b, edge) {
    const available = a === 0 ? edge - indent : edge;
    const gaps = gapSum[b - 1] - gapSum[a];
    const last = b === n;
    const space = spaceSum[b - 1] - spaceSum[a];
    const natural = widthSum[b] - widthSum[a] + space;
    const letters = letterSum[b] - letterSum[a] + gaps;
    const reach = space * wLim + letters * em * tLim;
    const remaining = available - natural;

    if (-remaining > reach * 1.0001) {
      // Keep an indivisible word or equation available as a line on its own.
      if (b - a > 1) return null;
      return { width: natural, wordSpacing: 0, tracking: 0, t: 0, last, cost: 400 };
    }
    // t is the fraction of the permitted spacing adjustment. The final
    // line may tighten to pull up a word but must never stretch.
    const t = reach ? Math.max(-1, Math.min(last ? 0 : 1, remaining / reach)) : 0;
    const wordSpacing = gaps ? t * wLim * (space / gaps) : 0;
    const tracking = t * tLim * em;
    const width = natural + gaps * wordSpacing + letters * tracking;
    let cost = EYE.space * t * t;
    if (!last) {
      cost += gapCost(((available - width) / measure) * 100) + bonds[b - 1];
    } else if (n > 3) {
      const isCjkWidow = hasCjk && !gaps && inkSum[b] - inkSum[a] <= 2;
      if (isSingleUnit(a, b) || isCjkWidow) cost += widowCost;
      if (natural < stubMin) cost += 60;
    }
    return { width, wordSpacing, tracking, t, last, cost };
  }

  let best = null;
  // At a given break, only the next line depends on the previous tracking.
  // Its normalized value is in [-1, 1], so no path can recover more than
  // the cost of a jump from one extreme to the other.
  const maxJump = 4 * EYE.jump;
  for (let e = 0; e <= 8; e++) {
    // All remaining line costs are non-negative.
    const penalty = e * e * edgeWeight;
    if (best && penalty >= best.c) break;
    const edge = room - measure * e * 0.01;
    const at = Array.from({ length: n + 1 }, () => []);
    const cheapest = new Float64Array(n + 1).fill(Infinity);
    cheapest[0] = 0;
    at[0].push({ c: 0, t: null, prev: null });

    for (let a = 0; a < n; a++) {
      if (!at[a].length || (best && cheapest[a] + penalty >= best.c)) continue;
      for (let b = a + 1; b <= n; b++) {
        // Prune lines far too short to be chosen when the next piece also fits easily (keeps CJK fast).
        if (b + 1 < n && widthSum[b + 1] - widthSum[a] + (spaceSum[b] - spaceSum[a]) < edge * 0.55) continue;
        const q = evalLine(a, b, edge);
        if (!q) break;
        const lower = cheapest[a] + q.cost;
        if (lower > cheapest[b] + maxJump || (best && lower + penalty >= best.c)) continue;
        let top = null;
        for (let i = 0; i < at[a].length; i++) {
          const s = at[a][i];
          const jump = s.t === null || q.last ? 0 : EYE.jump * (s.t - q.t) * (s.t - q.t);
          const c = s.c + q.cost + jump;
          if ((!best || c + penalty < best.c) && (!top || c < top.c)) top = { c, t: q.t, prev: s, b, q };
        }
        if (top) {
          cheapest[b] = Math.min(cheapest[b], top.c);
          at[b].push(top);
        }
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
    fit.push(x.q);
    if (x.b < n) breaks.push(x.b - 1);
  }
  return { breaks: breaks.reverse(), fit: fit.reverse() };
}
