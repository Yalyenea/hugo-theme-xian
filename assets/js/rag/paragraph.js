import { ATOM_ATTACHED, ATOM_FREE, TRACK_LIMIT, countLetters, runJoints, solveEven, wordCount } from './lines.js';

const BLOCK_RE = /^(DIV|P|UL|OL|LI|PRE|TABLE|BLOCKQUOTE|H[1-6]|HR|FIGURE)$/;

// A space that falls on a native line break has no measurable DOM width.
const ctx = document.createElement('canvas').getContext('2d');

function langOf(el) {
  return (el.closest('[lang]')?.lang || '').toLowerCase().split('-')[0];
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

function isOutOfFlow(cs) {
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

export function isCandidate(el) {
  if (!el.isConnected) return false;
  if (el.closest('pre, table, nav, .toc, .profile, .katex-display')) return false;
  // Skip list items that contain nested blocks or explicit hard breaks.
  for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
    if (BLOCK_RE.test(c.tagName) || c.classList.contains('katex-display')) return false;
  }
  if (el.querySelector('br, .math-block, .katex:not(.math-inline *)')) return false;
  const raw = el.querySelector('.math-inline')
    ? Array.from(inlineNodes(el), node => node.data ?? ATOM_FREE).join('')
    : el.textContent;
  if (!raw) return false;
  const wc = wordCount(raw);
  return wc >= 8 && wc <= 600;
}

export function shouldRag(cs) {
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  if (cs.textAlign === 'center' || cs.textAlign === 'justify') return false;
  if (cs.whiteSpace && /^(nowrap|pre)$/.test(cs.whiteSpace)) return false;
  return true;
}

export function fontSpec(cs) {
  return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
}

// Words can span a native line wrap. Add individual fragments, not the
// bounding box across both lines.
function textWidth(range, node, start, end) {
  range.setStart(node, start);
  range.setEnd(node, end);
  const rects = range.getClientRects();
  let width = 0;
  for (let i = 0; i < rects.length; i++) width += rects[i].width;
  return width;
}

function inlineEdgeExtra(cs, side) {
  return (parseFloat(cs[`padding${side}`]) || 0) +
    (parseFloat(cs[`border${side}Width`]) || 0) +
    (parseFloat(cs[`margin${side}`]) || 0);
}

// Walk the live DOM into runs split by whitespace, then subdivide CJK/compound runs
// at valid break joints while keeping exact DOM insertion anchors.
function collectTokens(el, baseCs) {
  const lang = langOf(el);
  const range = document.createRange();
  // Read styles while the paragraph is intact. Reading after inserting
  // breaks would force another layout before the line spans are in place.
  const spacing = new Map();
  const atoms = new Set();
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

  function walk(parent, pcs) {
    let extraL = 0;
    let extraR = 0;
    spacing.set(parent, [parseFloat(pcs.letterSpacing) || 0, parseFloat(pcs.wordSpacing) || 0]);
    if (parent !== el) {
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
        let i = 0;
        while (i < data.length) {
          if (data[i] === ' ' || data[i] === '\t' || data[i] === '\n' || data[i] === '\r') {
            while (i < data.length && (data[i] === ' ' || data[i] === '\t' || data[i] === '\n' || data[i] === '\r')) i++;
            if (cur) {
              spaceBreaks[runs.length - 1] = { node: n, offset: i };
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
              text: slice,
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
        const cs = getComputedStyle(n);
        if (isOutOfFlow(cs)) continue;
        const aType = atomType(n);
        if (aType) {
          atoms.add(n);
          const rect = n.getBoundingClientRect();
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
          const inner = walk(n, cs);
          if (inner.first) trackSeg(inner.first);
          if (inner.last) lastSeg = inner.last;
        }
      }
    }

    if (extraL && firstSeg) firstSeg.padL += extraL;
    if (extraR && lastSeg) lastSeg.padR += extraR;
    return { first: firstSeg, last: lastSeg };
  }

  walk(el, baseCs);

  ctx.font = fontSpec(baseCs);
  const spaceW = ctx.measureText(' ').width + (parseFloat(baseCs.letterSpacing) || 0) + (parseFloat(baseCs.wordSpacing) || 0);
  const tokens = [];

  function makeBareBreak(run, off) {
    for (let s = 0; s < run.segs.length; s++) {
      const seg = run.segs[s];
      if (off > seg.runStart && off < seg.runEnd && seg.type === 'text') {
        return { node: seg.node, offset: seg.start + (off - seg.runStart) };
      }
      if (off === seg.runEnd && s + 1 < run.segs.length) {
        return { prev: seg, next: run.segs[s + 1] };
      }
    }
    return null;
  }

  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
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
          width += textWidth(range, seg.node, seg.start + a - seg.runStart, seg.start + b - seg.runStart);
          if (a === seg.runStart) width += seg.padL;
          if (b === seg.runEnd) width += seg.padR;
          chars += countLetters(slice);
        }
      }

      const internal = j < joints.length;
      tokens.push({
        text: piece, width, chars, joint: kind,
        space: internal || r === runs.length - 1 ? 0 : spaceW,
        breakAt: internal ? makeBareBreak(run, endOff) : spaceBreaks[r]
      });
      prevOff = endOff;
    }
  }

  return { tokens, spacing, atoms };
}

// Group text rects by vertical overlap so inline footnotes/code never look like extra lines.
function visualLineCount(el, limit) {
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
      if (!hit) {
        lines.push({ top: q.top, bottom: q.bottom });
        if (lines.length === limit) return limit;
      }
    }
  }
  return lines.length;
}

function insertBreak(el, bp) {
  // A CSS line feed keeps the original whitespace in selections and search.
  const br = document.createElement('span');
  br.setAttribute('aria-hidden', 'true');
  br.className = 'rag-br';

  if (bp.node) {
    bp.node.splitText(bp.offset).before(br);
    return;
  }

  const { prev, next } = bp;
  if (next.type === 'text' && next.start > 0) {
    next.node.splitText(next.start).before(br);
    return;
  }
  // Put a break before a link outside the link, not inside its first word.
  let anchor = next.node;
  while (!anchor.previousSibling && anchor.parentNode !== el &&
    !anchor.parentNode.contains(prev.node)) {
    anchor = anchor.parentNode;
  }
  anchor.before(br);
}

function applyLineSpans(el, fit, spacing, atoms) {
  const runs = [];
  const lineAtoms = [];
  let line = 0;

  function walk(parent) {
    for (let n = parent.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1) {
        if (n.classList.contains('rag-br')) { line++; continue; }
        if (atoms.has(n)) (lineAtoms[line] ??= []).push(n);
        else if (spacing.has(n)) walk(n);
      } else if (n.nodeType === 3 && /\S/.test(n.data)) {
        runs.push([n, line]);
      }
    }
  }
  walk(el);

  const perLine = [];
  for (const [textNode, lineIdx] of runs) {
    const f = fit[lineIdx];
    // Never stretch the last line, but still apply tightening when it pulls a widow up.
    if (!f || (f.last && !f.tracking && !f.wordSpacing)) continue;
    const [baseL, baseW] = spacing.get(textNode.parentNode);
    const span = document.createElement('span');
    span.className = 'rag-fit';
    span.style.letterSpacing = (baseL + f.tracking).toFixed(3) + 'px';
    span.style.wordSpacing = (baseW + f.wordSpacing).toFixed(3) + 'px';
    textNode.parentNode.insertBefore(span, textNode);
    span.appendChild(textNode);
    (perLine[lineIdx] ??= []).push({
      span, base: baseL, tracking: baseL + f.tracking, chars: countLetters(textNode.data.trimEnd())
    });
  }
  return { perLine, lineAtoms };
}

// Read all line boxes before updating any of them, including trailing
// inline formulas, code and footnote references in the measured edge.
function correctLines(jobs) {
  for (let pass = 0; pass < 3; pass++) {
    const updates = [];
    for (const { left, em, fit, perLine, lineAtoms } of jobs) {
      const limit = TRACK_LIMIT * em / 1000;
      for (let i = 0; i < fit.length; i++) {
        const spans = perLine[i];
        if (!spans) continue;
        let right = left;
        let chars = 0;
        for (const run of spans) {
          for (const rect of run.span.getClientRects()) right = Math.max(right, rect.right);
          chars += run.chars;
        }
        for (const atom of lineAtoms[i] || []) {
          right = Math.max(right, atom.getBoundingClientRect().right);
        }
        const err = right - left - fit[i].width;
        if (!chars || Math.abs(err) < 0.35) continue;
        for (const run of spans) {
          const max = fit[i].last ? run.base : run.base + limit;
          const next = Math.max(run.base - limit, Math.min(max, run.tracking - err / chars));
          if (Math.abs(next - run.tracking) < 0.0005) continue;
          run.tracking = next;
          updates.push(run);
        }
      }
    }
    if (!updates.length) break;
    for (const run of updates) run.span.style.letterSpacing = run.tracking.toFixed(3) + 'px';
  }
}

// Only change the spans owned by Good Rag. Links and KaTeX slots remain
// attached to their original observers and event handlers.
export function restore(el) {
  for (const span of el.querySelectorAll('.rag-fit')) span.replaceWith(...span.childNodes);
  for (const br of el.querySelectorAll('.rag-br')) br.remove();
  el.normalize();
  delete el.dataset.ragApplied;
}

export function readParagraph(el, slack) {
  const cs = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const padding = parseFloat(cs.paddingLeft) || 0;
  const measure = rect.width - padding - (parseFloat(cs.paddingRight) || 0);
  if (measure < 120 || visualLineCount(el, 2) < 2) return;
  const em = parseFloat(cs.fontSize);
  const indent = parseFloat(cs.textIndent) || 0;
  const { tokens, spacing, atoms } = collectTokens(el, cs);
  const plan = solveEven(tokens, measure - slack, indent, em);
  if (!plan || (!plan.breaks.length && !plan.fit[0].tracking && !plan.fit[0].wordSpacing)) return;
  const breaks = plan.breaks.map(i => tokens[i].breakAt);
  if (breaks.some(point => !point)) return;
  const offscreen = rect.top >= innerHeight || rect.bottom <= 0;
  return { el, left: rect.left + padding, em, breaks, fit: plan.fit, spacing, atoms, offscreen };
}

export function applyPlan({ el, left, em, breaks, fit, spacing, atoms }) {
  // Split in reverse order to keep offsets in earlier text nodes valid.
  for (let i = breaks.length - 1; i >= 0; i--) insertBreak(el, breaks[i]);
  el.dataset.ragApplied = '1';
  return { el, left, em, fit, ...applyLineSpans(el, fit, spacing, atoms) };
}

export function overflowing(jobs) {
  correctLines(jobs);
  return jobs.filter(job => visualLineCount(job.el, job.fit.length + 1) > job.fit.length)
    .map(job => job.el);
}
