(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let animations = [];

  function enter(stage) {
    animations = Array.from(stage.querySelectorAll("svg g"), (group, index) =>
      group.animate([
        { transform: "scale(.26) rotate(-22deg)", opacity: 0 },
        { transform: "scale(1.035) rotate(2deg)", opacity: 1, offset: .72 },
        { transform: "none", opacity: 1 },
      ], { duration: 740, delay: index * 75, easing: "cubic-bezier(.4,.1,.22,1)", fill: "backwards" })
    );
  }

  // Register in the head so fresh documents and browser Back share this timing.
  window.addEventListener("pagereveal", (event) => {
    if (reducedMotion.matches) return;
    const stage = document.querySelector(".site-signal");
    if (!stage) return;
    const opening = document.body.classList.contains("is-home");
    if (!event.viewTransition) {
      if (opening) enter(stage);
      return;
    }
    let paths = stage.querySelectorAll(".signal-highlight");
    if (!paths.length) {
      // Trace each colour's original path rather than adding another shape.
      stage.querySelectorAll("use.trace").forEach((path) => {
        const highlight = path.cloneNode(false);
        highlight.classList.add("signal-highlight");
        highlight.setAttribute("pathLength", "1");
        path.parentNode.append(highlight);
      });
      paths = stage.querySelectorAll(".signal-highlight");
    }
    event.viewTransition.finished.then(() => {
      animations = Array.from(paths, (path, index) => path.animate([
        { strokeDashoffset: opening ? 0.1 : -0.55, opacity: 0 },
        { opacity: 0.8, offset: 0.2 },
        { strokeDashoffset: opening ? -0.55 : 0.1, opacity: 0 },
      ], { duration: 650, delay: index * 55, easing: "ease-in-out" }));
    });
  });

  window.addEventListener("pageswap", () => {
    // A rapid second navigation should capture the settled signal.
    animations.forEach((animation) => animation.cancel());
  });
})();
