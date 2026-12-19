(function () {
  "use strict";

  // Brief success feedback for "Add to Calendar" buttons and the "Get in
  // Touch" email button (styled .btn-rsvp). The button keeps its width, swaps
  // its icon and text for a checkmark, and a polite live region announces the
  // result. Everything returns to normal after a short pause.

  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

  var toast = null;
  var hideTimer = 0;
  var showTimer = 0;

  function getToast() {
    if (toast) return toast;
    toast = document.createElement("div");
    toast.className = "action-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.setAttribute("aria-atomic", "true");
    document.body.appendChild(toast);
    return toast;
  }

  function announce(message) {
    var el = getToast();
    window.clearTimeout(hideTimer);
    window.clearTimeout(showTimer);
    el.classList.remove("is-visible");
    el.textContent = "";
    // Fill the live region on the next tick so a repeated message is announced.
    showTimer = window.setTimeout(function () {
      el.textContent = message;
      el.classList.add("is-visible");
      hideTimer = window.setTimeout(function () {
        el.classList.remove("is-visible");
      }, 2400);
    }, 20);
  }

  function markDone(button, label, message) {
    window.clearTimeout(button._actionTimer);
    if (!button._actionOriginalHtml) {
      button._actionOriginalHtml = button.innerHTML;
      button._actionMinWidth = Math.ceil(button.getBoundingClientRect().width);
    }
    button.classList.add("is-done");
    button.style.minWidth = button._actionMinWidth + "px";
    button.innerHTML = CHECK_SVG + " " + label;
    announce(message);
    button._actionTimer = window.setTimeout(function () {
      button.innerHTML = button._actionOriginalHtml;
      button._actionOriginalHtml = null;
      button.style.minWidth = "";
      button.classList.remove("is-done");
    }, 2200);
  }

  document.addEventListener("click", function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var cal = target.closest(".btn-calendar");
    if (cal) {
      markDone(cal, "Added", "Added to your calendar.");
      return;
    }

    var rsvp = target.closest(".btn-rsvp");
    if (rsvp) {
      markDone(rsvp, "Opening\u2026", "Opening your email app to get in touch.");
    }
  });
})();
