(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let highlights = [];

  // Register in the head so fresh documents and browser Back share this timing.
  window.addEventListener("pagereveal", (event) => {
    if (!event.viewTransition || reducedMotion.matches) return;
    const stage = document.querySelector(".site-orbit");
    if (!stage) return;
    const opening = document.body.classList.contains("is-home");
    let paths = stage.querySelectorAll(".orbit-highlight");
    if (!paths.length) {
      // Trace each colour's original path rather than adding another shape.
      stage.querySelectorAll("use.trace").forEach((path) => {
        const highlight = path.cloneNode(false);
        highlight.classList.add("orbit-highlight");
        highlight.setAttribute("pathLength", "1");
        path.parentNode.append(highlight);
      });
      paths = stage.querySelectorAll(".orbit-highlight");
    }
    event.viewTransition.finished.then(() => {
      highlights = Array.from(paths, (path, index) => path.animate([
        { strokeDashoffset: opening ? 0.1 : -0.55, opacity: 0 },
        { opacity: 0.8, offset: 0.2 },
        { strokeDashoffset: opening ? -0.55 : 0.1, opacity: 0 },
      ], { duration: 650, delay: index * 55, easing: "ease-in-out" }));
    });
  });

  window.addEventListener("pageswap", () => {
    // A rapid second navigation should capture the settled signal.
    highlights.forEach((animation) => animation.cancel());
  });
})();
