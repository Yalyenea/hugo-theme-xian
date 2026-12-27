(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let currentTurn;
  const flower = () => {
    const hour = new Date().getHours();
    document.documentElement.style.setProperty('--flower-light', 1 + .06 * Math.sin(hour * Math.PI / 12));
  };
  window.addEventListener('pageshow', flower);

  function stop() {
    currentTurn = null;
    const stage = document.querySelector(".site-signal");
    if (!stage) return;
    stage.classList.remove("is-entering");
    stage.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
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
    if (!event.viewTransition) {
      if (document.body.classList.contains("is-home")) stage.classList.add("is-entering");
      return;
    }
    turn(stage, event.viewTransition);
  });

  function turn(stage, transition) {
    currentTurn = transition;
    // A second navigation or theme switch may interrupt this turn.
    transition.ready.then(animateSignal, () => {});
    transition.finished.then(() => {
      if (currentTurn !== transition) return;
      currentTurn = null;
      stage.querySelectorAll(".signal-highlight").forEach((path, index) => path.animate([
        { strokeDashoffset: -0.55, opacity: 0 },
        { opacity: 0.8, offset: 0.2 },
        { strokeDashoffset: 0.1, opacity: 0 },
      ], { duration: 650, delay: index * 55, easing: "ease-in-out" }));
    });
  }

  window.turnSignal = update => {
    const stage = document.querySelector(".site-signal");
    if (!stage || reducedMotion.matches || !document.startViewTransition) {
      update?.();
      return;
    }
    stop();
    turn(stage, document.startViewTransition(update));
  };

  window.addEventListener("pageswap", stop);
  reducedMotion.addEventListener("change", stop);
})();
