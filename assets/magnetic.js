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
  //
  // The lean is clamped so a button (border included) keeps a small gap from
  // every other button and control. Close buttons therefore never touch or
  // overlap while one of them leans toward the pointer.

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
  var CLEARANCE = 4; // px kept between a leaning button and any other control

  // Controls that a leaning button must not touch. Buttons cover footers,
  // dialogs, tabs and the calendar grid; the classed links cover button-style
  // links and social icons.
  var OBSTACLES = [
    "button",
    ".social-btn",
    ".btn-primary",
    ".btn-secondary",
    ".btn-rsvp",
    ".btn-calendar",
    ".calendar-nav-btn",
    ".tab-btn",
    ".tab-toolbar-btn",
    ".calendar-view-btn",
    ".map-facade",
    ".tv-facade",
    ".puzzle-btn",
    ".puzzle-promotion-btn",
    ".puzzle-promotion-cancel",
    ".modal-close",
    ".copy-btn",
    ".faq-question",
    ".tournament-links a"
  ].join(", ");

  var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (motionQuery.matches || !finePointer.matches) return;

  // The footer's Reduce motion option adds to the device setting. Asking the
  // shared helper on each pointer move means switching it on takes effect at
  // once, without a reload.
  function motionOff() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return motionQuery.matches;
  }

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
    // The selected tournament tab stays seated on its sliding gold thumb, so
    // the two never drift apart while the pointer passes over the tab.
    if (el.classList.contains("tab-btn") && el.classList.contains("active")) return false;
    return el.getClientRects().length > 0;
  }

  function nearbyObstacles(rect, self) {
    var nodes = document.querySelectorAll(OBSTACLES);
    var list = [];
    var reach = MAX + CLEARANCE;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node === self || self.contains(node) || node.contains(self)) continue;
      var r = node.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right < rect.left - reach || r.left > rect.right + reach ||
          r.bottom < rect.top - reach || r.top > rect.bottom + reach) continue;
      list.push(r);
    }
    return list;
  }

  function fits(rest, dx, dy, obstacles) {
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (rest.left + dx < o.right + CLEARANCE &&
          rest.right + dx > o.left - CLEARANCE &&
          rest.top + dy < o.bottom + CLEARANCE &&
          rest.bottom + dy > o.top - CLEARANCE) {
        return false;
      }
    }
    return true;
  }

  function onPointerMove(event) {
    if (event.pointerType === "touch") return;
    if (motionOff()) {
      releaseAll();
      return;
    }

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

    // Measure from the resting position, then shorten the lean if it would
    // bring the button's border too close to another control.
    var rest = {
      left: bestRect.left - x,
      right: bestRect.right - x,
      top: bestRect.top - y,
      bottom: bestRect.bottom - y
    };
    var cx = (rest.left + rest.right) / 2;
    var cy = (rest.top + rest.bottom) / 2;
    var tx = clamp((px - cx) * PULL, MAX);
    var ty = clamp((py - cy) * PULL, MAX);
    var obstacles = nearbyObstacles(rest, best);
    if (!fits(rest, tx, ty, obstacles)) {
      var low = 0;
      var high = 1;
      for (var step = 0; step < 8; step++) {
        var mid = (low + high) / 2;
        if (fits(rest, tx * mid, ty * mid, obstacles)) low = mid;
        else high = mid;
      }
      tx *= low;
      ty *= low;
    }
    lean(best, tx, ty);
  }

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("mouseleave", releaseAll);
  window.addEventListener("blur", releaseAll);
  window.addEventListener("scroll", releaseAll, { passive: true });
  window.addEventListener("gcc:preferenceschange", releaseAll);
  if (motionQuery.addEventListener) {
    motionQuery.addEventListener("change", function (event) {
      if (event.matches) releaseAll();
    });
  }
})();
