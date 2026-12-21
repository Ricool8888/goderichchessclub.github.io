(function () {
  "use strict";

  // The Club History timeline on about.html is written into the page from
  // fixed milestones and assets/tournaments.json by scripts/render-timeline.mjs.
  // Each timeline button carries the id of a hidden detail block beside it.
  // Clicking a date or card copies that block into the full-screen window,
  // styled like the gallery lightbox. Escape, the Close button and a click
  // outside the window close it, and focus returns to the date that was chosen.
  var overlay = null;
  var panel = null;
  var closeBtn = null;
  var lastTrigger = null;

  function focusableInOverlay() {
    if (!overlay) return [];
    return Array.prototype.slice
      .call(overlay.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) {
        return el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement;
      });
  }

  function openDetails(trigger) {
    var targetId = trigger.getAttribute("data-timeline-target");
    var source = targetId ? document.getElementById(targetId) : null;
    if (!overlay || !panel || !source) return;

    lastTrigger = trigger;
    panel.innerHTML = source.innerHTML;
    panel.scrollTop = 0;

    var titleEl = source.querySelector(".timeline-detail-title");
    var title = titleEl ? titleEl.textContent.trim() : "Timeline details";
    overlay.setAttribute("aria-label", title + " - details");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("timeline-modal-open");

    if (closeBtn) closeBtn.focus();
  }

  function closeDetails() {
    if (!overlay || !overlay.classList.contains("open")) return;

    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("timeline-modal-open");
    panel.innerHTML = "";

    var trigger = lastTrigger;
    lastTrigger = null;
    if (trigger && trigger.isConnected) trigger.focus();
  }

  function init() {
    overlay = document.getElementById("timelineOverlay");
    panel = document.getElementById("timelinePanel");
    closeBtn = document.getElementById("timelineCloseBtn");
    if (!overlay || !panel) return;

    Array.prototype.forEach.call(document.querySelectorAll(".timeline-entry"), function (trigger) {
      trigger.addEventListener("click", function () {
        openDetails(trigger);
      });
    });

    if (closeBtn) closeBtn.addEventListener("click", closeDetails);

    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) closeDetails();
    });

    document.addEventListener("keydown", function (event) {
      if (!overlay.classList.contains("open")) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeDetails();
        return;
      }

      if (event.key === "Tab") {
        var focusable = focusableInOverlay();
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        var active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !overlay.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
