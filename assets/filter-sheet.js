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
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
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
    var backdropTimer = 0;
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
    var head = panel.querySelector(".filter-sheet-head");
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

    function clearBackdrop() {
      window.clearTimeout(backdropTimer);
      backdrop.style.transition = "";
      backdrop.style.opacity = "";
    }

    function open() {
      if (isOpen) return;
      isOpen = true;
      lastFocus = document.activeElement || trigger;
      clearBackdrop();
      panel.hidden = false;
      panel.classList.add("is-opening");
      backdrop.hidden = false;
      backdrop.classList.add("is-opening");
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
      panel.classList.remove("is-opening", "is-dragging", "is-snapping");
      panel.style.transform = "";
      backdrop.classList.remove("is-opening");
      clearBackdrop();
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

    function endOpenAnimation(event) {
      if (event.target === panel || event.target === backdrop) event.target.classList.remove("is-opening");
    }
    panel.addEventListener("animationend", endOpenAnimation);
    backdrop.addEventListener("animationend", endOpenAnimation);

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

    // Drag the sheet down to close, matching the gallery lightbox and share
    // sheet. The handle, the title row (apart from its Close button) and the
    // top of the filter list all start a drag, so a visitor does not have to
    // catch the small handle. A shorter drag or a cancelled touch springs
    // back. Reduced-motion visitors keep the plain Close and Show buttons.

    function canDrag() {
      return isOpen && !prefersReducedMotion();
    }

    function dragStartAllowed(target) {
      if (!target || !target.closest) return false;
      if (target.closest(".filter-sheet-foot")) return false;
      if (handle.contains(target)) return true;
      if (head.contains(target)) return !target.closest("button, a");
      // The filter list scrolls first; pulling down at its top drags the sheet.
      return body.contains(target) && body.scrollTop <= 0;
    }

    function fadeBackdrop(dy) {
      var height = Math.max(panel.offsetHeight, 1);
      var progress = Math.min(Math.max(dy, 0) / height, 1);
      backdrop.style.opacity = String(Math.max(0.15, 1 - progress * 0.85));
    }

    function restoreBackdrop() {
      window.clearTimeout(backdropTimer);
      backdrop.style.transition = "opacity 0.2s ease";
      backdrop.style.opacity = "";
      backdropTimer = window.setTimeout(function () {
        backdrop.style.transition = "";
      }, 220);
    }

    function startDrag(touch) {
      drag = { startX: touch.clientX, startY: touch.clientY, lastDy: 0, dragging: false };
    }

    function endDrag(event, cancelled) {
      if (!drag) return;
      if (event.touches && event.touches.length > 0) return;
      var g = drag;
      drag = null;
      if (!g.dragging) return;
      var touch = event.changedTouches && event.changedTouches[0];
      var dy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
      panel.classList.remove("is-dragging");
      var threshold = Math.min(140, window.innerHeight * 0.18);
      if (!cancelled && dy > threshold) {
        close();
      } else {
        panel.style.transform = "";
        panel.classList.add("is-snapping");
        restoreBackdrop();
        window.setTimeout(function () { panel.classList.remove("is-snapping"); }, 320);
      }
    }

    panel.addEventListener("touchstart", function (event) {
      if (!canDrag() || drag || event.touches.length !== 1) return;
      if (!dragStartAllowed(event.target)) return;
      startDrag(event.touches[0]);
    }, { passive: true });

    panel.addEventListener("touchmove", function (event) {
      if (!drag || event.touches.length !== 1) return;
      var touch = event.touches[0];
      var dx = touch.clientX - drag.startX;
      var dy = touch.clientY - drag.startY;

      if (!drag.dragging) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Upward moves scroll the list; sideways moves are left alone.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 1.15) { drag = null; return; }
        if (body.contains(event.target) && body.scrollTop > 0) { drag = null; return; }
        drag.dragging = true;
        panel.classList.remove("is-opening", "is-snapping");
        backdrop.classList.remove("is-opening");
        panel.classList.add("is-dragging");
      }

      if (event.cancelable) event.preventDefault();
      drag.lastDy = dy;
      panel.style.transform = "translateY(" + Math.max(0, dy) + "px)";
      fadeBackdrop(dy);
    }, { passive: false });

    panel.addEventListener("touchend", function (event) { endDrag(event, false); }, { passive: true });
    panel.addEventListener("touchcancel", function (event) { endDrag(event, true); }, { passive: true });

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
