(function () {
  "use strict";

  // Adds a pressed state on finger and mouse presses so controls still feel
  // responsive on phones where CSS :active can be unreliable. The state is
  // shared by every button and button-like link; the scale and reduced-motion
  // rules live in assets/style.css.
  //
  // Every real <button> (not a link styled as a button) also gets a spring
  // "squeeze": it shrinks a little while held and springs back when released.
  // This covers buttons that have no hover effect of their own, like the
  // puzzle of the day controls on touch screens. Controls with their own
  // spring press in the stylesheet (theme switch, calendar days, tabs,
  // copy/share/listen buttons, magnetic buttons, ...) are left to those rules
  // so the squeeze is never applied twice.
  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  var SELECTOR = "button, .btn-primary, .btn-secondary, .btn-join, .btn-calendar, .magnetic-btn, .social-btn";
  var SQUEEZE_DOWN = 85;
  var SQUEEZE_UP = 340;
  var SQUEEZE_SCALE = 0.94;
  var SQUEEZE_SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
  // Buttons whose press squeeze is already drawn in assets/style.css.
  var NO_SQUEEZE = [
    ".theme-toggle", ".magnetic-btn", ".calendar-day", ".tab-btn",
    ".calendar-view-btn", ".copy-btn", ".social-btn", ".gallery-item",
    ".faq-toggle-all", ".back-to-top", ".post-share-btn", ".post-print-btn",
    ".listen-btn", ".listen-pause-btn", ".lightbox-slideshow"
  ].join(", ");
  var active = null;
  var keySqueezed = null;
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

  function canSqueeze(el) {
    if (!el || el.tagName !== "BUTTON" || el.disabled) return false;
    if (typeof el.animate !== "function") return false;
    if (el.matches && el.matches(NO_SQUEEZE)) return false;
    if (prefersReducedMotion()) return false;
    return true;
  }

  function endSqueeze(el, springBack) {
    if (!el || !el._squeezeAnim) return;
    var anim = el._squeezeAnim;
    var from = el._squeezeFrom || SQUEEZE_SCALE;
    el._squeezeAnim = null;
    try { anim.cancel(); } catch (e) {}
    if (!springBack || typeof el.animate !== "function") return;
    try {
      var up = el.animate(
        [{ scale: String(from) }, { scale: "1" }],
        { duration: SQUEEZE_UP, easing: SQUEEZE_SPRING, fill: "none" }
      );
      up.onfinish = function () { try { up.cancel(); } catch (e) {} };
    } catch (e) {}
  }

  function startSqueeze(el) {
    if (!canSqueeze(el)) return;
    endSqueeze(el, false);
    try {
      el._squeezeAnim = el.animate(
        [{ scale: "1" }, { scale: String(SQUEEZE_SCALE) }],
        { duration: SQUEEZE_DOWN, easing: "ease-out", fill: "forwards" }
      );
      el._squeezeFrom = SQUEEZE_SCALE;
    } catch (e) {
      el._squeezeAnim = null;
    }
  }

  function clear() {
    if (!active) {
      tracking = false;
      return;
    }
    var el = active;
    active = null;
    tracking = false;
    el.classList.remove("is-pressed");
    endSqueeze(el, true);
  }

  function press(event) {
    if (event.button && event.button !== 0) return;
    if (prefersReducedMotion()) return;
    var el = targetFor(event.target);
    if (!el) return;
    if (active && active !== el) {
      active.classList.remove("is-pressed");
      endSqueeze(active, true);
    }
    active = el;
    tracking = true;
    startX = event.clientX;
    startY = event.clientY;
    el.classList.add("is-pressed");
    if (el.tagName === "BUTTON") startSqueeze(el);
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

  // Keyboard activation gets the same squeeze on Space and Enter. The squeezed
  // button is remembered, so its spring release still runs when the key is
  // let go after the button moved focus, closed its panel or hid itself.
  function releaseKeySqueeze() {
    if (!keySqueezed) return;
    var el = keySqueezed;
    keySqueezed = null;
    endSqueeze(el, true);
  }

  document.addEventListener("keydown", function (event) {
    if (event.repeat) return;
    if (event.key !== " " && event.key !== "Enter" && event.key !== "Spacebar") return;
    var target = event.target;
    if (!target || !target.closest) return;
    var el = target.closest("button");
    if (!el || el.disabled || el._squeezeAnim) return;
    if (targetFor(el) !== el) return; // selected tabs and calendar views stay seated
    if (keySqueezed && keySqueezed !== el) releaseKeySqueeze();
    startSqueeze(el);
    if (el._squeezeAnim) keySqueezed = el;
  });
  document.addEventListener("keyup", releaseKeySqueeze);
  window.addEventListener("blur", releaseKeySqueeze);
  document.addEventListener("focusout", function (event) {
    if (!keySqueezed) return;
    if (!keySqueezed.isConnected || event.target === keySqueezed) releaseKeySqueeze();
  });
})();
