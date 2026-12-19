(function () {
  "use strict";

  // Magnetic buttons: when the mouse pointer comes near one of these buttons,
  // it leans toward the pointer, then springs back once the pointer moves
  // away. The list lives here rather than in the pages, so buttons drawn by
  // scripts (Add to Calendar, the promotion picker) are covered too.
  //
  // Left out on purpose: the social media row and its share menu, the menu
  // bar and its Contact Us button, the theme switch, the calendar day squares
  // and the Month / List switch. The day squares are grid cells and the view
  // switch is clipped by its rounded container, so moving them would break
  // their alignment.
  //
  // Phones and tablets, keyboard visitors and anyone whose device asks for
  // reduced motion keep the ordinary, still buttons.

  var SELECTOR = [
    ".btn-primary",
    ".btn-secondary",
    ".btn-rsvp",
    ".btn-calendar",
    ".calendar-nav-btn",
    ".tab-btn",
    ".map-facade",
    ".tv-facade",
    ".puzzle-btn",
    ".puzzle-promotion-btn",
    ".puzzle-promotion-cancel",
    ".modal-close"
  ].join(", ");

  var REACH = 70;   // px outside the button where the pull begins
  var PULL = 0.35;  // how far the button follows the pointer (share of offset)
  var MAX = 16;     // px, the largest lean in any direction

  var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (motionQuery.matches || !finePointer.matches) return;

  function clamp(value, limit) {
    if (value > limit) return limit;
    if (value < -limit) return -limit;
    return value;
  }

  function lean(el, x, y) {
    el.classList.add("magnetic-btn", "is-pulled");
    el.style.transform = "translate3d(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px, 0)";
    el._magX = x;
    el._magY = y;
  }

  function release(el) {
    if (!el || !el.classList.contains("is-pulled")) return;
    el.classList.remove("is-pulled");
    el.style.transform = "";
    el._magX = 0;
    el._magY = 0;
  }

  function releaseAll() {
    var pulled = document.querySelectorAll(".magnetic-btn.is-pulled");
    for (var i = 0; i < pulled.length; i++) release(pulled[i]);
  }

  function eligible(el) {
    if (el.disabled) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    return el.getClientRects().length > 0;
  }

  function onPointerMove(event) {
    if (event.pointerType === "touch") return;

    var px = event.clientX;
    var py = event.clientY;
    var buttons = document.querySelectorAll(SELECTOR);
    var best = null;
    var bestDistance = REACH;
    var bestRect = null;
    var i, el, x, y, rect, dx, dy, distance;

    for (i = 0; i < buttons.length; i++) {
      el = buttons[i];
      if (!eligible(el)) continue;
      rect = el.getBoundingClientRect();
      // The rect already includes any lean applied on the last frame; remove
      // it so the button is measured where it rests.
      x = el._magX || 0;
      y = el._magY || 0;
      dx = Math.max(rect.left - x - px, 0, px - (rect.right - x));
      dy = Math.max(rect.top - y - py, 0, py - (rect.bottom - y));
      distance = Math.sqrt(dx * dx + dy * dy);
      if (distance <= bestDistance) {
        best = el;
        bestDistance = distance;
        bestRect = rect;
      }
    }

    for (i = 0; i < buttons.length; i++) {
      if (buttons[i] !== best) release(buttons[i]);
    }

    if (!best) return;

    x = best._magX || 0;
    y = best._magY || 0;
    var cx = (bestRect.left - x + bestRect.right - x) / 2;
    var cy = (bestRect.top - y + bestRect.bottom - y) / 2;
    lean(best, clamp((px - cx) * PULL, MAX), clamp((py - cy) * PULL, MAX));
  }

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("mouseleave", releaseAll);
  window.addEventListener("blur", releaseAll);
  window.addEventListener("scroll", releaseAll, { passive: true });
  if (motionQuery.addEventListener) {
    motionQuery.addEventListener("change", function (event) {
      if (event.matches) releaseAll();
    });
  }
})();
