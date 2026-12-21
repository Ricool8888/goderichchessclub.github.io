(function () {
  "use strict";

  // Card spotlight: tracks the pointer over weekly meeting cards, content
  // cards (such as Club Rules), tournament cards, sponsor cards, blog post
  // cards, merch products and the About page number cards, and writes
  // --mouse-x and --mouse-y onto the hovered card. style.css uses those values
  // to draw a soft gold glow around the border near the pointer. Mouse and pen
  // only; touch screens and visitors who ask for reduced motion keep plain
  // cards.

  var SELECTOR = ".meeting-card, .content-card, .tournament-card, .sponsor-card, .post-card, .merch-product, .stat-card";
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (motion.matches || !fine.matches) return;

  // The footer's Reduce motion option adds to the device setting.
  function motionOff() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return motion.matches;
  }

  var lit = null;

  function clear() {
    if (!lit) return;
    lit.classList.remove("spotlight-lit");
    lit = null;
  }

  function onMove(event) {
    if (event.pointerType === "touch") return;
    if (motionOff()) {
      clear();
      return;
    }
    var target = event.target;
    var card = target && target.closest ? target.closest(SELECTOR) : null;
    if (!card) {
      clear();
      return;
    }
    var rect = card.getBoundingClientRect();
    card.style.setProperty("--mouse-x", (event.clientX - rect.left) + "px");
    card.style.setProperty("--mouse-y", (event.clientY - rect.top) + "px");
    if (lit !== card) {
      clear();
      card.classList.add("spotlight-lit");
      lit = card;
    }
  }

  document.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("mouseleave", clear);
  window.addEventListener("blur", clear);
  window.addEventListener("scroll", clear, { passive: true });
  window.addEventListener("gcc:preferenceschange", clear);
  if (motion.addEventListener) {
    motion.addEventListener("change", function (event) {
      if (event.matches) clear();
    });
  }
})();
