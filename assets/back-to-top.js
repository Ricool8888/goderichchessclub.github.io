(function () {
  "use strict";

  // A small Back to top button that appears after the first screen. It sits
  // above the copy toast so the two never overlap, jumps instantly for
  // reduced-motion visitors, and moves focus to the top of the page.
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");

  function init() {
    if (document.querySelector(".back-to-top")) return;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "back-to-top";
    btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>' +
      "</svg>";
    document.body.appendChild(btn);

    var ticking = false;

    function update() {
      ticking = false;
      var threshold = Math.max(400, window.innerHeight * 0.75);
      var visible = window.pageYOffset > threshold;
      btn.classList.toggle("is-visible", visible);
      btn.tabIndex = visible ? 0 : -1;
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();

    btn.addEventListener("click", function () {
      var behavior = reduce && reduce.matches ? "auto" : "smooth";
      try {
        window.scrollTo({ top: 0, behavior: behavior });
      } catch (e) {
        window.scrollTo(0, 0);
      }
      var main = document.getElementById("main-content") || document.querySelector("main");
      if (main) {
        if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
        main.focus({ preventScroll: true });
      } else {
        btn.blur();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
