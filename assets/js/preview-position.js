const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// A wrapped link occupies several disjoint rectangles. Its bounding box can
// include an entire paragraph of unrelated text.
function anchorRect(anchor, pointer) {
  if (!pointer) return anchor.getClientRects()[0];
  if (anchor.matches('.math-block, .math-inline')) {
    return pointer.target.closest('.base, .tag').getBoundingClientRect();
  }
  const range = document.createRange();
  range.selectNodeContents(anchor);
  const { clientX: x, clientY: y } = pointer;
  const rects = [...range.getClientRects()].filter(r => r.width && r.height);
  return rects.find(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)
    || rects.find(r => y >= r.top && y <= r.bottom) || anchor.getBoundingClientRect();
}

export function previewPosition(pane, content) {
  const grip = pane.querySelector('#preview-grip');
  const mast = document.getElementById('mast');
  const toc = document.querySelector('.toc');
  const gap = 10;
  const edge = 12;
  let up, origin, min, max, preferred, storageKey, drag;

  function resize(height) {
    const size = Math.round(clamp(height, min, max));
    pane.style.height = size + 'px';
    pane.style.top = (up ? origin - size : origin) + 'px';
    grip.setAttribute('aria-valuenow', size);
  }

  function place(anchor, pointer) {
    const line = anchorRect(anchor, pointer);
    // KaTeX splits a display into bases of different heights. Clear the whole display.
    const display = anchor.matches('.math-block');
    const rect = display || anchor.matches('a') ? anchor.getBoundingClientRect() : line;
    const pageWidth = document.documentElement.clientWidth;
    const top = Math.max(0, mast.getBoundingClientRect().bottom) + edge;
    const bottom = innerHeight - edge;
    const right = pageWidth - edge;
    const x = display ? (rect.left + rect.right) / 2
      : pointer ? clamp(pointer.clientX, line.left, line.right) : (line.left + line.right) / 2;
    const y = pointer ? clamp(pointer.clientY, line.top, line.bottom) : (line.top + line.bottom) / 2;
    const math = pane.querySelector('.formula-scroll');
    storageKey = math ? 'xian-math-height' : 'xian-note-height';
    pane.style.height = 'auto';
    grip.hidden = true;
    pane.style.width = 'max-content';
    const column = content.getBoundingClientRect();
    const contents = toc?.getBoundingClientRect();
    const leftSpace = column.left - edge - gap;
    const rightSpace = right - column.right - gap;
    const margin = Math.min(leftSpace, rightSpace);
    const outside = !math && margin >= 212;
    const boundary = contents?.left > x ? Math.min(right, contents.left - gap) : right;
    const width = outside ? Math.min(386, margin)
      : Math.min(boundary - edge, math ? clamp(math.scrollWidth + 4, 226, 720) : 386);
    pane.style.width = width + 'px';

    const natural = math || anchor.matches('.footnote-ref') ? pane.offsetHeight : Infinity;
    grip.hidden = natural <= 175;
    preferred = Math.min(natural + grip.offsetHeight, 390);
    const saved = Number(localStorage.getItem(storageKey)) || preferred;
    const desired = Math.min(saved, natural, bottom - top);
    let left, ceiling = top;

    if (outside) {
      // Keep notes in the margin through the entire resize, clear of the outline.
      const belowToc = contents ? Math.max(top, contents.bottom + gap) : top;
      const useRight = x > (column.left + column.right) / 2 && y - desired / 2 >= belowToc;
      if (useRight) ceiling = belowToc;
      left = useRight ? column.right + gap : column.left - gap - width;
      up = y > (ceiling + bottom) / 2;
      origin = clamp(y - desired / 2, ceiling, bottom - desired) + (up ? desired : 0);
    } else {
      // Equations sit above the reference. Only move below if there is more room.
      const above = rect.top - gap - top;
      const below = bottom - rect.bottom - gap;
      up = math ? above >= desired || above >= below : below < desired && above > below;
      const tall = !anchor.href && rect.height > 48 && Math.max(above, below) < 150;
      origin = up ? (tall ? y - 18 : rect.top) - gap : (tall ? y + 18 : rect.bottom) + gap;
      left = clamp(x - width / 2, edge, boundary - width);
    }
    origin = clamp(origin, ceiling, bottom);
    pane.style.left = left + 'px';
    pane.toggleAttribute('data-up', up);
    const room = Math.floor(up ? origin - ceiling : bottom - origin);
    grip.hidden = natural <= 175 || room < 155;
    max = Math.min(natural + grip.offsetHeight, room);
    min = Math.min(max, 150);
    grip.setAttribute('aria-valuemin', min);
    grip.setAttribute('aria-valuemax', max);
    resize(saved);
  }

  function save() {
    localStorage.setItem(storageKey, grip.getAttribute('aria-valuenow'));
  }
  function reset() {
    localStorage.removeItem(storageKey);
    resize(preferred);
  }
  grip.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    grip.setPointerCapture(event.pointerId);
    pane.classList.add('resizing');
    drag = { start: event.clientY, height: pane.offsetHeight };
  });
  grip.addEventListener('pointermove', event => {
    if (!drag || !grip.hasPointerCapture(event.pointerId)) return;
    resize(drag.height + (up ? -1 : 1) * (event.clientY - drag.start));
  });
  grip.addEventListener('lostpointercapture', () => {
    if (drag && pane.offsetHeight !== drag.height) save();
    drag = null;
    pane.classList.remove('resizing');
  });
  grip.addEventListener('dblclick', reset);
  grip.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Home') return reset();
    const grow = (event.key === 'ArrowUp') === up;
    resize(event.key === 'End' ? max : pane.offsetHeight + (grow ? 24 : -24));
    save();
  });
  return place;
}
