import { river } from './gallery/river.js';
import { stars } from './gallery/stars.js';
import { wheat } from './gallery/wheat.js';
import { yesterday, mirror } from './gallery/reflections.js';
import { ink } from './gallery/ink.js';
import { strings } from './gallery/strings.js';
import { snow } from './gallery/snow.js';
import { rain } from './gallery/rain.js';
import { wind } from './gallery/wind.js';

const footer = document.querySelector('.home-footer');
const stage = footer.querySelector('.footer-gallery');
const shuffle = footer.querySelector('.new-scene');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const renderers = { river, stars, wheat, yesterday, mirror, ink, strings, snow, rain, wind };
const works = JSON.parse(stage.dataset.scenes);
const prose = JSON.parse(stage.dataset.prose);
const issues = Number(stage.dataset.issues);
let pluck = 0;
document.querySelector('.mast-string').addEventListener('xian-pluck', event => {
  pluck = event.detail;
  if (footer.dataset.scene === 'strings' && nearby && !reduced.matches) current?.enter?.();
});

function takePluck() {
  const value = pluck;
  pluck = 0;
  return value;
}
let index = Math.floor(Math.random() * works.length), nearby = false;
let current, prepared, transition, prepareTimer, clock, settings;

function announceScene() {
  document.dispatchEvent(new CustomEvent('xian-scene', { detail: works[index].name }));
}

function paint(i) {
  const { w, height, d } = settings;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(height * d);
  canvas.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
  return { canvas, ...renderers[works[i].name](canvas, settings) };
}

function setScene() {
  const { name, label } = works[index];
  footer.dataset.scene = name;
  footer.dataset.tone = current.tone || name;
  stage.setAttribute('aria-label', label);
}

function activate() {
  if (!reduced.matches && !document.hidden && nearby) current?.enter?.();
  prepareNext();
}

function prepareNext() {
  if (!nearby || document.hidden || prepared || transition) return;
  clearTimeout(prepareTimer);
  prepareTimer = setTimeout(() => {
    prepared = paint((index + 1) % works.length);
  }, 180);
}

function endTransition() {
  if (!transition) return;
  transition.fade.cancel();
  transition.previous.remove();
  transition = null;
}

function advance() {
  clearTimeout(prepareTimer);
  index = (index + 1) % works.length;
  announceScene();
  if (!settings) return sync();
  current.stop?.(true);

  // A second click halfway through a dissolve starts from the visible blend.
  if (transition) {
    const ctx = current.canvas.getContext('2d');
    ctx.save();
    ctx.resetTransform();
    ctx.globalAlpha = 1 - Number(getComputedStyle(current.canvas).opacity);
    ctx.drawImage(transition.previous, 0, 0);
    ctx.restore();
    endTransition();
  }
  const previous = current.canvas;
  current = prepared || paint(index);
  prepared = null;
  setScene();
  stage.append(current.canvas);
  if (reduced.matches) {
    previous.remove();
    prepareNext();
    return;
  }

  // Leave the outgoing picture opaque under the incoming canvas, even at 50%.
  const fade = current.canvas.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 860, easing: 'cubic-bezier(.4, 0, .2, 1)',
  });
  transition = { previous, fade };
  fade.onfinish = () => {
    if (transition?.fade !== fade) return;
    endTransition();
    activate();
  };
}

function sync() {
  clearTimeout(clock);
  clearTimeout(prepareTimer);
  if (!nearby || document.hidden || reduced.matches) {
    current?.stop?.();
    endTransition();
  }
  if (!nearby || document.hidden) {
    prepared = null;
    return;
  }

  const now = new Date();
  const hour = now.getHours();
  const time = hour + now.getMinutes() / 60;
  const month = now.getMonth() + 1;
  const date = month * 100 + now.getDate();
  const next = new Date(now);
  next.setMinutes(15 * (Math.floor(now.getMinutes() / 15) + 1), 0, 0);
  clock = setTimeout(sync, next - now);

  // Keep the composition above the links, with the foreground extending behind them.
  const w = stage.clientWidth, h = stage.clientHeight, height = footer.clientHeight;
  const d = Math.min(devicePixelRatio, 2, 3200 / w);
  const dark = document.documentElement.dataset.xianTheme === 'dark';
  const paper = getComputedStyle(document.body).backgroundColor;
  const key = [w, h, height, d, paper, dark, date, next.getTime()].join('/');
  if (settings?.key !== key) {
    endTransition();
    current?.stop?.();
    settings = {
      w, h, height, d, paper, dark, hour, time, month, prose, issues, takePluck,
      night: hour < 5 || hour >= 19, seed: Math.imul(date, 2654435761), key,
    };
    current = paint(index);
    prepared = null;
    setScene();
    stage.replaceChildren(current.canvas);
  }
  if (!transition) activate();
}

function interact(event) {
  if (!event.isPrimary || reduced.matches) return;
  if (event.type !== 'pointerdown' && event.type !== 'pointermove' && !current?.drag) return;
  current?.disturb?.(event);
}

announceScene();
stage.hidden = false;
shuffle.disabled = false;
stage.addEventListener('pointerdown', interact);
stage.addEventListener('pointermove', interact);
stage.addEventListener('pointerup', interact);
stage.addEventListener('pointercancel', interact);
shuffle.addEventListener('click', advance);
footer.querySelector('.to-top').addEventListener('click', event => {
  event.preventDefault();
  document.querySelector('.brand').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' });
});
new IntersectionObserver(entries => {
  nearby = entries.at(-1).isIntersecting;
  sync();
}, { rootMargin: '200px' }).observe(footer);
const resize = new ResizeObserver(sync);
resize.observe(stage);
resize.observe(footer);
new MutationObserver(sync).observe(document.documentElement, { attributeFilter: ['data-xian-theme', 'data-xian-palette'] });
reduced.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
