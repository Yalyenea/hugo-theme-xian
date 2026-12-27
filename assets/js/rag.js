// Size changes and lazy math share one queue. Only work near the reader.
import { initMath } from './math.js';
import { initReading } from './reading.js';
import {
  applyPlan, fontSpec, isCandidate, overflowing, readParagraph, restore, shouldRag
} from './rag/paragraph.js';

const SELECTOR = '.post-content p, .post-content li, .project p, .entry > span';
const SLACK = [1, 3, 6, 12, 20];
const BATCH_SIZE = 4;
let measurements = new WeakMap();
const nearby = new Set();
const pending = new Set();
const selected = new Set();
const checks = new Map();
let frame = 0;

// Fit the first screen and section jumps in one turn. For paragraphs still
// outside the viewport, use the next frame's layout to check line endings.
function fitBatch(batch, { prefetch = false, attempt = 0 } = {}) {
  while (batch.length) {
    for (const el of batch) {
      checks.delete(el);
      if (el.dataset.ragApplied) restore(el);
    }
    if (attempt === SLACK.length) return;
    const plans = batch.map(el => readParagraph(el, SLACK[attempt])).filter(Boolean);
    const immediate = [];
    for (const plan of plans) {
      const job = applyPlan(plan);
      if (prefetch && !attempt && plan.offscreen) checks.set(plan.el, job);
      else immediate.push(job);
    }
    batch = overflowing(immediate);
    attempt++;
  }
}

function layoutKey(cs) {
  return [cs.width, fontSpec(cs), cs.letterSpacing, cs.wordSpacing].join('|');
}

function deferSelection(el) {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.containsNode(el, true)) return false;
  selected.add(el);
  measurements.delete(el);
  return true;
}

// Only record sizes at the front of the queue. A fast scroll may cancel
// a pending paragraph before it is measured.
function needsLayout(el) {
  const cs = getComputedStyle(el);
  if (!el.clientWidth || !shouldRag(cs) || el.querySelector('.math-inline:empty') || deferSelection(el)) return false;
  const key = layoutKey(cs);
  let changed = measurements.get(el) !== key;
  measurements.set(el, key);
  for (const slot of el.querySelectorAll('.math-inline')) {
    const width = slot.getBoundingClientRect().width;
    if (measurements.get(slot) !== width) changed = true;
    measurements.set(slot, width);
  }
  return changed;
}

function schedule() {
  if ((pending.size || checks.size) && !frame) frame = requestAnimationFrame(processQueue);
}

function processQueue() {
  frame = 0;
  if (checks.size) {
    const jobs = Array.from(checks.values()).filter(({ el }) =>
      !pending.has(el) && measurements.get(el) === layoutKey(getComputedStyle(el)) && !deferSelection(el));
    checks.clear();
    fitBatch(overflowing(jobs), { attempt: 1 });
  }
  const batch = [];
  for (const el of pending) {
    pending.delete(el);
    if (needsLayout(el)) batch.push(el);
    if (batch.length === BATCH_SIZE) break;
  }
  fitBatch(batch, { prefetch: true });
  schedule();
}

// Restoring a formula with its previous width leaves line breaks valid.
const sizes = new ResizeObserver(entries => {
  for (const { target, contentRect } of entries) {
    const math = target.classList.contains('math-inline');
    if (math && !target.firstChild) continue;
    if (!contentRect.width) continue;
    const key = math ? contentRect.width : layoutKey(getComputedStyle(target));
    if (measurements.get(target) === key) continue;
    pending.add(math ? target.closest(SELECTOR) : target);
  }
  schedule();
});

// Stay more than one page ahead in both directions, including Page Up/Down.
const visibility = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) {
      nearby.add(target);
      sizes.observe(target);
      for (const slot of target.querySelectorAll('.math-inline')) sizes.observe(slot);
      if (!measurements.has(target)) pending.add(target);
    } else {
      nearby.delete(target);
      sizes.unobserve(target);
      for (const slot of target.querySelectorAll('.math-inline')) sizes.unobserve(slot);
      pending.delete(target);
      selected.delete(target);
    }
  }
  schedule();
}, { rootMargin: '125% 0px' });

function start() {
  const math = initMath();
  initReading(math);
  const listMode = document.getElementById('list-mode');
  const candidates = Array.from(document.querySelectorAll(SELECTOR)).filter(isCandidate);
  if (!math && !candidates.length) return;

  // First paint, opened details and large jumps cannot wait for the observers.
  // Render equations first, then measure text, then align the target.
  function fitViewport(scope = document, heading = null) {
    if (listMode && document.documentElement.hasAttribute('data-compact')) return;
    const margin = heading ? parseFloat(getComputedStyle(heading).scrollMarginTop) : 0;
    const top = () => heading ? heading.getBoundingClientRect().top - margin : 0;
    math?.renderViewport(scope, top(), !!heading);
    const start = top();
    // Fitting two-line summaries onto one line can reveal another row.
    const end = start + innerHeight * (listMode ? 1.25 : 1);
    const visible = candidates.filter(el => {
      if (!scope.contains(el) || el.closest('details:not([open]) > :not(summary)')) return false;
      // Measuring a summary inside a skipped archive row forces its subtree to lay out.
      const rect = (listMode ? el.parentElement : el).getBoundingClientRect();
      return rect.bottom > start && rect.top < end && needsLayout(el);
    });
    fitBatch(visible);
    heading?.scrollIntoView();
  }

  function followHash() {
    if (!location.hash) return fitViewport();
    // On a direct link the deferred script can run before :target is set.
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1)).replace(/^\^/, 'block-');
    } catch {
      return fitViewport();
    }
    math?.followEquation(id);
    const heading = document.getElementById(id)?.closest('.post-content :is(h2,h3,h4,h5,h6)');
    fitViewport(document, heading);
  }

  followHash();
  for (const el of candidates) visibility.observe(el);
  window.addEventListener('hashchange', followHash);
  document.querySelector('.post-content')?.addEventListener('toggle', ({ target }) => {
    if (target.matches('details[open]')) fitViewport(target);
  }, true);
  if (listMode) {
    const root = document.documentElement;
    // Compact lists have no measurable summaries until the mode changes.
    new MutationObserver(() => {
      if (!root.hasAttribute('data-compact')) fitViewport();
    }).observe(root, { attributeFilter: ['data-compact'] });
  }

  // Scrollbar jumps can skip the entire preload area in one frame.
  let lastY = scrollY;
  window.addEventListener('scroll', () => {
    const distance = Math.abs(scrollY - lastY);
    lastY = scrollY;
    if (distance > innerHeight) fitViewport();
  }, { passive: true });

  document.addEventListener('selectionchange', () => {
    if (!selected.size) return;
    for (const el of selected) pending.add(el);
    selected.clear();
    schedule();
  });
  document.fonts.addEventListener('loadingdone', ({ fontfaces }) => {
    if (fontfaces.every(face => face.family.startsWith('KaTeX_'))) return;
    measurements = new WeakMap();
    for (const el of nearby) pending.add(el);
    schedule();
  });
}

start();
