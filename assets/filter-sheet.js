(function () {
  "use strict";

  // A phone filter / sort panel that rises from the bottom of the screen,
  // matching the share sheet. It can be dragged down to close, keeps focus
  // inside while open, makes the rest of the page inert, and closes on Escape,
  // a backdrop click, the Close button or the Show results button. Pages build
  // the controls inside it and use the returned controller to open and close.
  //
  //   var sheet = window.GCCFilterSheet.create({
  //     id: "booksFilterSheet",
  //     title: "Sort books",
  //     trigger: sortButton,
  //     clearLabel: "Clear filters",
  //     doneLabel: "Show books",
  //     onClear: clearAll,
  //     onOpen: highlightActiveOption
  //   });
  //   sheet.getBody().appendChild(controlNode);
  //   sheet.open(); sheet.close(); sheet.setStatus("12 books");

  var uid = 0;

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function focusable(panel) {
    return Array.prototype.slice.call(
      panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return !el.disabled && el.getClientRects().length > 0;
    });
  }

  function create(options) {
    options = options || {};
    uid += 1;
    var id = options.id || "filterSheet" + uid;
    var titleId = id + "Title";
    var trigger = options.trigger || null;
    var maxWidth = options.maxWidth || 640;
    var media = window.matchMedia ? window.matchMedia("(max-width: " + maxWidth + "px)") : null;
    var lastFocus = null;
    var drag = null;
    var isOpen = false;

    var backdrop = document.createElement("div");
    backdrop.className = "filter-sheet-backdrop";
    backdrop.setAttribute("hidden", "");
    document.body.appendChild(backdrop);

    var panel = document.createElement("div");
    panel.className = "filter-sheet";
    panel.id = id;
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", titleId);
    panel.innerHTML =
      '<div class="filter-sheet-handle" aria-hidden="true"></div>' +
      '<div class="filter-sheet-head">' +
        '<h2 class="filter-sheet-title" id="' + titleId + '"></h2>' +
        '<button type="button" class="filter-sheet-close" aria-label="Close filters">&times;</button>' +
      '</div>' +
      '<p class="filter-sheet-status" role="status" aria-live="polite" aria-atomic="true"></p>' +
      '<div class="filter-sheet-body"></div>' +
      '<div class="filter-sheet-foot">' +
        '<button type="button" class="filter-sheet-clear">' + escapeHtml(options.clearLabel || "Clear filters") + '</button>' +
        '<button type="button" class="filter-sheet-done">' + escapeHtml(options.doneLabel || "Show results") + '</button>' +
      '</div>';

    var titleEl = panel.querySelector(".filter-sheet-title");
    var statusEl = panel.querySelector(".filter-sheet-status");
    var body = panel.querySelector(".filter-sheet-body");
    var closeBtn = panel.querySelector(".filter-sheet-close");
    var clearBtn = panel.querySelector(".filter-sheet-clear");
    var doneBtn = panel.querySelector(".filter-sheet-done");
    var handle = panel.querySelector(".filter-sheet-handle");
    if (titleEl) titleEl.textContent = options.title || "Filters";

    document.body.appendChild(panel);

    if (options.body) {
      (Array.isArray(options.body) ? options.body : [options.body]).forEach(function (node) {
        if (node) body.appendChild(node);
      });
    }

    if (trigger) {
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.setAttribute("aria-controls", id);
      trigger.setAttribute("aria-expanded", "false");
      trigger.addEventListener("click", function () { if (isOpen) close(); else open(); });
    }

    function escapeHtml(text) {
      return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function inertBackground() {
      Array.prototype.forEach.call(document.body.children, function (child) {
        if (child === panel || child === backdrop || child.tagName === "SCRIPT") return;
        if (child.classList && (child.classList.contains("copy-toast") || child.classList.contains("share-toast") || child.classList.contains("action-toast"))) return;
        if (child._filterInertedBySheet) return;
        child._filterWasInert = !!child.inert;
        child._filterInertedBySheet = true;
        if (!child.inert) child.inert = true;
      });
    }

    function restoreBackground() {
      Array.prototype.forEach.call(document.body.children, function (child) {
        if (!child._filterInertedBySheet) return;
        child.inert = child._filterWasInert;
        delete child._filterInertedBySheet;
        delete child._filterWasInert;
      });
    }

    function open() {
      if (isOpen) return;
      isOpen = true;
      lastFocus = document.activeElement || trigger;
      panel.hidden = false;
      backdrop.hidden = false;
      document.body.classList.add("filter-sheet-open");
      if (trigger) trigger.setAttribute("aria-expanded", "true");
      inertBackground();
      if (typeof options.onOpen === "function") options.onOpen(controller);
      var target = panel.querySelector("[data-filter-autofocus]");
      if (!target || target.getClientRects().length === 0) target = focusable(panel)[0] || closeBtn;
      if (target) target.focus();
    }

    function close(restoreFocus) {
      if (!isOpen) return;
      isOpen = false;
      panel.hidden = true;
      panel.classList.remove("is-dragging", "is-snapping");
      panel.style.transform = "";
      backdrop.hidden = true;
      document.body.classList.remove("filter-sheet-open");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
      restoreBackground();
      drag = null;
      if (typeof options.onClose === "function") options.onClose();
      if (restoreFocus !== false) {
        var target = lastFocus && lastFocus.getClientRects && lastFocus.getClientRects().length ? lastFocus : trigger;
        if (target && typeof target.focus === "function") target.focus();
      }
      lastFocus = null;
    }

    backdrop.addEventListener("click", function () { close(); });
    closeBtn.addEventListener("click", function () { close(); });
    doneBtn.addEventListener("click", function () {
      if (typeof options.onDone === "function") options.onDone(controller);
      close();
    });
    clearBtn.addEventListener("click", function () {
      if (typeof options.onClear === "function") options.onClear(controller);
      if (clearBtn.getClientRects().length) {
        clearBtn.focus();
      } else {
        var stops = focusable(panel);
        if (stops.length) stops[0].focus();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (!isOpen) return;
      if (event.key === "Escape" || event.key === "Esc") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;
      var stops = focusable(panel);
      if (!stops.length) return;
      event.preventDefault();
      var at = stops.indexOf(document.activeElement);
      var next = event.shiftKey
        ? (at <= 0 ? stops.length - 1 : at - 1)
        : (at === -1 || at >= stops.length - 1 ? 0 : at + 1);
      stops[next].focus();
    });

    // Drag the handle down to close, matching the share sheet.
    function canDrag() {
      return isOpen && !prefersReducedMotion();
    }

    function endDrag(event, cancelled) {
      if (!drag) return;
      var g = drag;
      drag = null;
      var touch = event.changedTouches && event.changedTouches[0];
      var dy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
      panel.classList.remove("is-dragging");
      var threshold = Math.min(140, window.innerHeight * 0.18);
      if (!cancelled && dy > threshold) {
        close();
      } else {
        panel.style.transform = "";
        panel.classList.add("is-snapping");
        window.setTimeout(function () { panel.classList.remove("is-snapping"); }, 320);
      }
    }

    handle.addEventListener("touchstart", function (event) {
      if (!canDrag() || event.touches.length !== 1) return;
      drag = { startY: event.touches[0].clientY, lastDy: 0 };
      panel.classList.remove("is-snapping");
      panel.classList.add("is-dragging");
    }, { passive: true });

    handle.addEventListener("touchmove", function (event) {
      if (!drag || event.touches.length !== 1) return;
      var dy = Math.max(0, event.touches[0].clientY - drag.startY);
      drag.lastDy = dy;
      if (event.cancelable) event.preventDefault();
      panel.style.transform = "translateY(" + dy + "px)";
    }, { passive: false });

    handle.addEventListener("touchend", function (event) { endDrag(event, false); }, { passive: true });
    handle.addEventListener("touchcancel", function (event) { endDrag(event, true); }, { passive: true });

    if (media) {
      var onMediaChange = function () {
        if (!media.matches && isOpen) close(false);
      };
      if (typeof media.addEventListener === "function") media.addEventListener("change", onMediaChange);
      else if (typeof media.addListener === "function") media.addListener(onMediaChange);
    }

    var controller = {
      id: id,
      panel: panel,
      trigger: trigger,
      getBody: function () { return body; },
      open: open,
      close: close,
      isOpen: function () { return isOpen; },
      setStatus: function (text) { statusEl.textContent = text || ""; },
      refresh: function () {
        if (isOpen) {
          var stops = focusable(panel);
          if (!panel.contains(document.activeElement) && stops.length) stops[0].focus();
        }
      }
    };

    return controller;
  }

  window.GCCFilterSheet = { create: create };
})();
