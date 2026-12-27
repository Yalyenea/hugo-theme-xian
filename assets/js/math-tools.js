export function mathTools(formulas, anchors, render) {
  const en = document.documentElement.lang.startsWith('en');
  const copyLabel = en ? 'Copy LaTeX' : '复制 LaTeX';

  function copyButton(slot) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'formula-copy';
    button.textContent = copyLabel;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(formulas.get(slot).source);
        button.textContent = en ? 'Copied' : '已复制';
      } catch {
        button.textContent = en ? 'Copy failed' : '复制失败';
      }
      setTimeout(() => { button.textContent = copyLabel; }, 1400);
    };
    return button;
  }

  function addCopy(slot) {
    slot.append(copyButton(slot));
  }

  function equation(trigger) {
    const slot = trigger.hash ? anchors.get(trigger.hash.slice(1)) : trigger;
    if (!formulas.has(slot)) return;
    render(slot);
    const image = slot.firstElementChild.cloneNode(true);
    for (const node of image.querySelectorAll('[id]')) node.removeAttribute('id');
    const scroll = document.createElement('div');
    scroll.className = 'formula-scroll';
    scroll.append(image);
    return { scroll, button: copyButton(slot) };
  }

  return { addCopy, equation };
}
