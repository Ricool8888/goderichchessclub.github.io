// Shared live search helpers for every search bar on the site.
//
// Each search bar that uses window.GCCLiveSearch.attach(input, options) gets:
//
//   1. A clear "x" button inside the search field, shown while there is text.
//   2. A dissolve effect when the "x" is clicked: the typed text breaks into
//      small pieces that drift and fade away before the search clears.
//   3. A live results panel that appears above the search bar as the visitor
//      types. When the bar is stuck near the top of the screen and there is
//      not enough room above it, the panel opens below the bar instead so
//      the results stay readable.
//
// options:
//   results(query)  -> array of { title, meta, href, onSelect } objects. If
//                      the array is empty the panel says so.
//   emptyText       -> optional text (or function of the query) for no matches.
//   maxResults      -> most results shown in the panel (default 8).
//   inline          -> true to skip the results panel; the page draws its own
//                      live results (used by the Search & shortcuts palette).
//
// The returned controller has sync(), show(), hide(), refresh() and clear().
(function () {
  "use strict";

  var uid = 0;

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function make(tag, className) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  }

  function attach(input, options) {
    if (!input) return null;
    options = options || {};

    var id = "liveSearchPanel" + (++uid);
    var resultsFor = typeof options.results === "function" ? options.results : null;
    var usePanel = !options.inline && !!resultsFor;
    var maxResults = options.maxResults || 8;

    // ---- Field wrapper and the clear "x" button inside the field. ----
    var field = make("div", "search-field");
    var parent = input.parentNode;
    parent.insertBefore(field, input);

    // Move the input into the wrapper. Its id, label link, classes and
    // listeners stay attached to the same element.
    field.appendChild(input);

    var clearBtn = make("button", "search-clear-btn");
    clearBtn.type = "button";
    clearBtn.setAttribute("aria-label", "Clear search");
    clearBtn.title = "Clear search";
    clearBtn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">' +
        '<path d="M6 6l12 12M18 6L6 18"/>' +
      '</svg>';
    clearBtn.hidden = true;
    field.appendChild(clearBtn);

    if (!input.getAttribute("autocomplete")) input.setAttribute("autocomplete", "off");
    if (!input.getAttribute("spellcheck")) input.setAttribute("spellcheck", "false");

    // ---- Live results panel (above the search bar). ----
    var panel = null;
    var headingEl = null;
    var listEl = null;
    var emptyEl = null;
    var open = false;
    var items = [];

    if (usePanel) {
      panel = make("div", "live-search-panel");
      panel.id = id;
      panel.hidden = true;
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-label", "Search results");

      headingEl = make("p", "live-search-heading");
      headingEl.setAttribute("role", "status");
      headingEl.setAttribute("aria-live", "polite");
      headingEl.setAttribute("aria-atomic", "true");
      listEl = make("ul", "live-search-list");
      emptyEl = make("p", "live-search-empty");
      emptyEl.setAttribute("role", "status");
      emptyEl.setAttribute("aria-live", "polite");
      emptyEl.hidden = true;

      panel.appendChild(headingEl);
      panel.appendChild(listEl);
      panel.appendChild(emptyEl);
      field.appendChild(panel);
      field.classList.add("has-live-panel");

      var controls = input.getAttribute("aria-controls");
      input.setAttribute("aria-controls", controls ? controls + " " + id : id);

      input.addEventListener("keydown", function (event) {
        if (!open) return;
        if (event.key === "ArrowDown") {
          var first = items[0];
          if (first) {
            event.preventDefault();
            first.focus();
          }
          return;
        }
        if (event.key === "Enter" && !event.isComposing) {
          var firstItem = items[0];
          if (firstItem) {
            event.preventDefault();
            firstItem.click();
          }
        }
      });
    }

    // ---- Clear button state and the dissolve effect. ----
    var dissolving = false;
    var dissolveTimer = 0;
    var dissolveEl = null;

    function updateClear() {
      clearBtn.hidden = input.value.length === 0;
    }

    function removeDissolveEl() {
      if (dissolveEl && dissolveEl.parentNode) dissolveEl.parentNode.removeChild(dissolveEl);
      dissolveEl = null;
      input.classList.remove("is-dissolving");
    }

    function cancelDissolve() {
      if (!dissolving) return;
      window.clearTimeout(dissolveTimer);
      dissolveTimer = 0;
      dissolving = false;
      removeDissolveEl();
    }

    function finishClear(focusInput) {
      dissolving = false;
      removeDissolveEl();
      updateClear();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      if (focusInput && input.isConnected && input.getClientRects().length) {
        try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      }
    }

    function clearImmediately() {
      cancelDissolve();
      input.value = "";
      finishClear(true);
    }

    function startDissolve() {
      var value = input.value;
      if (!value) return;
      hidePanel();
      if (prefersReducedMotion()) {
        clearImmediately();
        return;
      }

      cancelDissolve();

      var style = window.getComputedStyle(input);
      var padLeft = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
      var padRight = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
      var hasFocus = document.activeElement === input || document.activeElement === clearBtn;

      var overlay = make("span", "search-dissolve");
      overlay.setAttribute("aria-hidden", "true");
      overlay.style.top = input.offsetTop + "px";
      overlay.style.left = input.offsetLeft + "px";
      overlay.style.width = input.offsetWidth + "px";
      overlay.style.height = input.offsetHeight + "px";
      overlay.style.paddingLeft = (isFinite(padLeft) ? padLeft : 0) + "px";
      overlay.style.paddingRight = (isFinite(padRight) ? padRight : 0) + "px";
      overlay.style.fontFamily = style.fontFamily;
      overlay.style.fontSize = style.fontSize;
      overlay.style.fontWeight = style.fontWeight;
      overlay.style.fontStyle = style.fontStyle;
      overlay.style.letterSpacing = style.letterSpacing;
      overlay.style.lineHeight = style.lineHeight;
      overlay.style.color = style.color;

      var textWrap = make("span", "search-dissolve-text");
      textWrap.style.transform = "translateX(" + (-input.scrollLeft) + "px)";

      var chars = Array.from ? Array.from(value) : value.split("");
      var count = chars.length;
      var lastDelay = 0;
      chars.forEach(function (ch, index) {
        var piece = make("span", "search-dissolve-char");
        piece.textContent = ch === " " ? "\u00a0" : ch;
        var spread = count > 1 ? index / (count - 1) : 0;
        var dx = (Math.random() - 0.5) * 28;
        var dy = -6 - Math.random() * 20;
        var rot = (Math.random() - 0.5) * 44;
        var scale = 0.55 + Math.random() * 0.35;
        var delay = Math.round(spread * 120 + Math.random() * 45);
        if (delay > lastDelay) lastDelay = delay;
        piece.style.setProperty("--sx", dx.toFixed(1) + "px");
        piece.style.setProperty("--sy", dy.toFixed(1) + "px");
        piece.style.setProperty("--sr", rot.toFixed(1) + "deg");
        piece.style.setProperty("--ss", scale.toFixed(2));
        piece.style.setProperty("--sd", delay + "ms");
        textWrap.appendChild(piece);
      });
      overlay.appendChild(textWrap);
      field.appendChild(overlay);
      dissolveEl = overlay;

      // Hide the input text at once (the overlay shows it dissolving) and
      // empty the value so anything typed during the effect starts fresh.
      // Keep the caret in the field so typing during the dissolve cancels
      // the effect and starts a new search.
      input.classList.add("is-dissolving");
      input.value = "";
      updateClear();
      dissolving = true;
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }

      var total = 470 + lastDelay + 40;
      dissolveTimer = window.setTimeout(function () {
        if (!dissolving) return;
        dissolveTimer = 0;
        var keepFocus = hasFocus && (document.activeElement === clearBtn ||
          document.activeElement === input || document.activeElement === document.body);
        finishClear(keepFocus);
      }, total);
    }

    clearBtn.addEventListener("click", function (event) {
      event.preventDefault();
      startDissolve();
    });

    input.addEventListener("input", function () {
      if (dissolving) cancelDissolve();
      updateClear();
      if (usePanel) updatePanel();
    });

    input.addEventListener("focus", function () {
      updateClear();
    });

    // ---- Results panel rendering and placement. ----
    function hidePanel() {
      if (!panel || !open) return;
      open = false;
      panel.hidden = true;
    }

    function placePanel() {
      if (!panel || !open) return;
      panel.classList.remove("is-below");
      panel.style.maxHeight = "";
      var rect = field.getBoundingClientRect();
      var gap = 8;
      var edge = 12;
      // Do not let the panel slide under the sticky header; the top edge is
      // below the header whenever the header is pinned to the top of the page.
      var header = document.querySelector(".site-header");
      if (header) {
        var headerStyle = window.getComputedStyle(header);
        if (headerStyle.position === "fixed" || headerStyle.position === "sticky") {
          var headerRect = header.getBoundingClientRect();
          if (headerRect.bottom > 0) edge = Math.max(edge, headerRect.bottom + 8);
        }
      }
      var above = rect.top - gap - edge;
      var below = window.innerHeight - rect.bottom - gap - edge;
      var placeBelow = above < 120 && below > above;
      var space = placeBelow ? below : above;
      if (placeBelow) panel.classList.add("is-below");
      var limit = Math.max(80, Math.min(320, space));
      panel.style.maxHeight = limit + "px";
    }

    function selectResult(result) {
      hidePanel();
      if (typeof result.onSelect === "function") result.onSelect(result);
      if (input.isConnected && input.getClientRects().length) {
        try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      }
    }

    function buildItem(result) {
      var item = make("button", "live-search-item");
      item.type = "button";
      item.addEventListener("click", function () {
        selectResult(result);
      });
      if (result.title) {
        var title = make("span", "live-search-title");
        title.textContent = result.title;
        item.appendChild(title);
      }
      if (result.meta) {
        var meta = make("span", "live-search-meta");
        meta.textContent = result.meta;
        item.appendChild(meta);
      }
      return item;
    }

    function updatePanel() {
      if (!usePanel) return;
      var query = input.value.trim();
      if (!query) {
        hidePanel();
        return;
      }

      var all = resultsFor(query);
      if (!Array.isArray(all)) all = [];
      var shown = all.slice(0, maxResults);

      listEl.innerHTML = "";
      items = [];
      shown.forEach(function (result) {
        if (!result) return;
        var li = make("li", "live-search-item-wrap");
        var item = buildItem(result);
        li.appendChild(item);
        listEl.appendChild(li);
        items.push(item);
      });

      if (!all.length) {
        headingEl.hidden = true;
        listEl.hidden = true;
        var text = typeof options.emptyText === "function"
          ? options.emptyText(query)
          : options.emptyText;
        emptyEl.textContent = text || "No results for \u201c" + query + "\u201d.";
        emptyEl.hidden = false;
      } else {
        headingEl.hidden = false;
        listEl.hidden = false;
        emptyEl.hidden = true;
        var label = all.length === 1 ? "1 result" : all.length + " results";
        if (all.length > shown.length) {
          label += " \u00b7 showing first " + shown.length;
        }
        headingEl.textContent = label;
      }

      panel.hidden = false;
      open = true;
      placePanel();
    }

    if (panel) {
      // Keep focus in the search field while a result is clicked, so the
      // panel does not close before the click reaches the result.
      panel.addEventListener("mousedown", function (event) {
        event.preventDefault();
      });

      panel.addEventListener("keydown", function (event) {
        if (!open) return;
        var index = items.indexOf(document.activeElement);
        if (event.key === "ArrowDown" || event.key === "ArrowUp" ||
            event.key === "Home" || event.key === "End") {
          if (!items.length) return;
          event.preventDefault();
          var next = index;
          if (event.key === "Home") next = 0;
          else if (event.key === "End") next = items.length - 1;
          else if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
          else next = index <= 0 ? items.length - 1 : index - 1;
          items[next].focus();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          hidePanel();
          if (input.isConnected) {
            try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
          }
        }
      });

      field.addEventListener("focusout", function () {
        window.setTimeout(function () {
          if (open && !field.contains(document.activeElement)) hidePanel();
        }, 0);
      });

      document.addEventListener("pointerdown", function (event) {
        if (!open) return;
        if (field.contains(event.target)) return;
        hidePanel();
      });

      // Keep the panel beside its field when the page scrolls (for example a
      // sticky toolbar or the page shifting as results shrink the list). Hide
      // it only once the field itself is off screen.
      window.addEventListener("scroll", function () {
        if (!open) return;
        var rect = field.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) {
          hidePanel();
          return;
        }
        placePanel();
      }, { passive: true });

      window.addEventListener("resize", function () {
        if (open) placePanel();
      });
    }

    updateClear();

    return {
      sync: function () {
        if (dissolving && input.value) cancelDissolve();
        updateClear();
        if (open) updatePanel();
      }
    };
  }

  window.GCCLiveSearch = {
    attach: attach
  };
})();
