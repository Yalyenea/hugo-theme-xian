(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let animations = [];

  function enter(stage) {
    animations = Array.from(stage.querySelectorAll(".signal-layer"), (group, index) =>
      group.animate([
        { transform: "scale(.26) rotate(-22deg)", opacity: 0 },
        { transform: "scale(1.035) rotate(2deg)", opacity: 1, offset: .72 },
        { transform: "none", opacity: 1 },
      ], { duration: 740, delay: index * 75, easing: "cubic-bezier(.4,.1,.22,1)", fill: "backwards" })
    );
  }

  function stop() {
    for (const animation of animations) animation.cancel();
    animations = [];
  }

  function resonate(stage, strength, delay = 0) {
    if (reducedMotion.matches || !stage) return;
    stop();
    const canvas = stage.querySelector("canvas");
    if (canvas && !canvas.hidden) {
      canvas.dispatchEvent(new CustomEvent("pulse", { detail: strength }));
      return;
    }
    stage.querySelectorAll(".signal-layer").forEach((layer, i) => {
      const turn = [8, -6, 5][i] * strength;
      const timing = { duration: 640, delay: delay + i * 55 };
      animations.push(layer.animate([
        { transform: "none" },
        { transform: `rotate(${turn}deg) scale(${1 + .065 * Math.abs(strength)})`, offset: .28 },
        { transform: `rotate(${-turn * .24}deg) scale(.985)`, offset: .65 },
        { transform: "none" },
      ], { ...timing, easing: "ease-in-out" }));
      // Follow the existing curve. Its pathLength is normalized to one turn.
      const start = i / 3;
      animations.push(layer.querySelector(".signal-highlight").animate([
        { strokeDashoffset: start, opacity: 0 },
        { opacity: 1, offset: .18 },
        { opacity: .9, offset: .65 },
        { strokeDashoffset: start - Math.sign(turn) * .55, opacity: 0 },
      ], timing));
    });
  }

  // Keep the snapshot at its destination size. Animating width/height would
  // make every frame of the flight wait for the article's layout.
  function animateSignal() {
    const group = document.getAnimations().find(animation =>
      animation.effect?.pseudoElement === "::view-transition-group(xian-signal)");
    if (!group) return;
    const [from, to] = group.effect.getKeyframes();
    if (!from?.width || !to?.width || !from.transform || !to.transform) return;
    const scale = parseFloat(from.width) / parseFloat(to.width);
    group.effect.setKeyframes([
      { transform: from.transform + " scale(" + scale + ")" },
      { transform: to.transform },
    ]);
  }

  // Register in the head so fresh documents and browser Back share this timing.
  window.addEventListener("pagereveal", (event) => {
    if (reducedMotion.matches) return;
    const stage = document.querySelector(".site-signal");
    if (!stage) return;
    const opening = document.body.classList.contains("is-home");
    if (!event.viewTransition) {
      if (opening) enter(stage);
      else resonate(stage, .8);
      return;
    }
    // A second navigation can skip the transition before snapshots are ready.
    event.viewTransition.ready.then(() => {
      animateSignal();
      resonate(stage, opening ? -1 : 1, 320);
    }, () => {});
  });

  window.addEventListener("xian-pluck", event => {
    resonate(document.querySelector(".site-signal"), event.detail);
  });
  window.addEventListener("pageswap", stop);
  reducedMotion.addEventListener("change", stop);
})();
