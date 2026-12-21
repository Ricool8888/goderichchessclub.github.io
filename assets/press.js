(function () {
  "use strict";

  // Adds a pressed state on finger and mouse presses so controls still feel
  // responsive on phones where CSS :active can be unreliable. The state is
  // shared by every button and button-like link; the scale and reduced-motion
  // rules live in assets/style.css.
  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  var SELECTOR = "button, .btn-primary, .btn-secondary, .btn-join, .btn-calendar, .magnetic-btn, .social-btn";
  var active = null;
  var tracking = false;
  var startX = 0;
  var startY = 0;

  function targetFor(node) {
    if (!node || !node.closest) return null;
    var el = node.closest(SELECTOR);
    if (!el || el.disabled) return null;
    // The selected calendar view and tournament tab stay seated on their
    // gold thumb; only inactive controls press in.
    if (el.matches && el.matches('.tab-btn.active, .calendar-view-btn[aria-pressed="true"]')) return null;
    return el;
  }

  function clear() {
    if (active) active.classList.remove("is-pressed");
    active = null;
    tracking = false;
  }

  function press(event) {
    if (event.button && event.button !== 0) return;
    if (prefersReducedMotion()) return;
    var el = targetFor(event.target);
    if (!el) return;
    if (active && active !== el) active.classList.remove("is-pressed");
    active = el;
    tracking = true;
    startX = event.clientX;
    startY = event.clientY;
    el.classList.add("is-pressed");
  }

  function move(event) {
    if (!tracking || !active) return;
    if (Math.abs(event.clientX - startX) > 12 || Math.abs(event.clientY - startY) > 12) clear();
  }

  document.addEventListener("pointerdown", press, { passive: true });
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerup", clear, { passive: true });
  document.addEventListener("pointercancel", clear, { passive: true });
  window.addEventListener("blur", clear);
  document.addEventListener("dragstart", clear);
})();
