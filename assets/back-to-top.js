(function () {
  "use strict";

      // A small Back to top button that appears after the first screen. It sits
  // above the copy toast so the two never overlap, jumps instantly for
  // reduced-motion visitors, and moves focus to the top of the page. A thin
  // gold ring fills around it as the page is read; the ring is hidden from
  // assistive technology and the button keeps its plain name.
  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  var RING_RADIUS = 21;
  var RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  function init() {
    if (document.querySelector(".back-to-top")) return;

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "back-to-top";
    btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML =
      '<svg class="back-to-top-ring" viewBox="0 0 48 48" aria-hidden="true">' +
        '<circle class="back-to-top-ring-track" cx="24" cy="24" r="21"/>' +
        '<circle class="back-to-top-ring-fill" cx="24" cy="24" r="21"/>' +
      '</svg>' +
      '<svg class="back-to-top-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>' +
      "</svg>";
    document.body.appendChild(btn);

    var ringFill = btn.querySelector(".back-to-top-ring-fill");
    if (ringFill) {
      ringFill.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2) + " " + RING_CIRCUMFERENCE.toFixed(2);
      ringFill.style.strokeDashoffset = RING_CIRCUMFERENCE.toFixed(2);
    }

    var ticking = false;

    function update() {
      ticking = false;
      var threshold = Math.max(400, window.innerHeight * 0.75);
      var visible = window.pageYOffset > threshold;
      btn.classList.toggle("is-visible", visible);
      btn.tabIndex = visible ? 0 : -1;

      if (ringFill) {
        var root = document.documentElement;
        var maxScroll = Math.max(0, root.scrollHeight - window.innerHeight);
        var ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.pageYOffset / maxScroll)) : 0;
        ringFill.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);
      }
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("load", onScroll);
    update();

    btn.addEventListener("click", function () {
      var behavior = prefersReducedMotion() ? "auto" : "smooth";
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
