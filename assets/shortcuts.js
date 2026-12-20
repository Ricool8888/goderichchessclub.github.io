(function () {
  "use strict";

  // Keyboard shortcuts: press ? or Ctrl/Cmd + K to open a small menu that
  // jumps to Events, Tournaments or Rules, or switches the theme. Shift + D
  // switches the theme directly, from anywhere except a text field. Escape
  // closes the menu, arrow keys move through the items and Tab stays inside
  // it. A visible "Keyboard shortcuts" button and hint are added to the
  // footer, so visitors can find the shortcut without knowing it in advance.
  // On pages with a search box, / focuses it and Escape clears what was typed.

  var overlay = null;
  var panel = null;
  var lastFocus = null;
  var filterInput = null;
  var emptyMessage = null;
  var resultCount = null;

  function isTyping(target) {
    if (!target || !target.tagName) return false;
    if (target.isContentEditable) return true;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function visibleSearchInput() {
    var inputs = document.querySelectorAll('input[type="search"]');
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].getClientRects().length) return inputs[i];
    }
    return null;
  }

  function allItems() {
    return panel ? Array.prototype.slice.call(panel.querySelectorAll(".shortcut-item")) : [];
  }

  function items() {
    return allItems().filter(function (item) { return !item.hidden; });
  }

  function tabbables() {
    if (!panel) return [];
    var stops = [];
    if (filterInput) stops.push(filterInput);
    stops = stops.concat(items());
    var closeBtn = panel.querySelector(".shortcut-close");
    if (closeBtn) stops.push(closeBtn);
    return stops;
  }

  function applyFilter() {
    var query = filterInput ? filterInput.value.trim().toLowerCase() : "";
    var shown = 0;
    allItems().forEach(function (item) {
      var haystack = (item.textContent + " " + (item.getAttribute("href") || "") + " " + (item.id || "")).toLowerCase();
      var match = !query || haystack.indexOf(query) !== -1;
      item.hidden = !match;
      if (match) shown += 1;
    });
    if (emptyMessage) emptyMessage.hidden = shown > 0;
    if (resultCount) {
      if (!query) resultCount.textContent = "";
      else if (!shown) resultCount.textContent = "No shortcuts match.";
      else resultCount.textContent = shown === 1 ? "1 shortcut matches." : shown + " shortcuts match.";
    }
  }

  function focusFrom(list, index) {
    if (!list.length) return;
    var wrapped = ((index % list.length) + list.length) % list.length;
    list[wrapped].focus();
  }

  function openPalette() {
    if (!overlay || !overlay.hidden) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add("shortcut-open");
    if (filterInput) {
      filterInput.value = "";
      applyFilter();
      filterInput.focus();
    } else {
      focusFrom(items(), 0);
    }
  }

  function closePalette() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove("shortcut-open");
    if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus();
    }
    lastFocus = null;
  }

  function toggleTheme() {
    var toggle = document.getElementById("themeToggle");
    if (toggle) toggle.click();
  }

  function addFooterHint() {
    var container = document.querySelector(".site-footer .container");
    if (!container || container.querySelector(".footer-shortcuts")) return;

    var row = document.createElement("p");
    row.className = "footer-shortcuts";
    row.innerHTML =
      '<button type="button" class="footer-shortcuts-btn" data-shortcuts-open aria-haspopup="dialog">Keyboard shortcuts <span aria-hidden="true">(?)</span></button>' +
      '<span class="footer-shortcuts-hint">Press <kbd>?</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> to open &middot; <kbd>Shift</kbd> + <kbd>D</kbd> toggles dark mode</span>';

    var lastUpdated = container.querySelector(".last-updated");
    if (lastUpdated) container.insertBefore(row, lastUpdated);
    else container.appendChild(row);

    row.querySelector("[data-shortcuts-open]").addEventListener("click", openPalette);
  }

  function build() {
    overlay = document.createElement("div");
    overlay.className = "shortcut-overlay";
    overlay.id = "shortcutPalette";
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="shortcut-panel" role="dialog" aria-modal="true" aria-labelledby="shortcutTitle">' +
        '<div class="shortcut-header">' +
          '<h2 class="shortcut-title" id="shortcutTitle">Shortcuts</h2>' +
          '<button type="button" class="shortcut-close" aria-label="Close shortcuts">&times;</button>' +
        '</div>' +
        '<div class="shortcut-search">' +
          '<label class="sr-only" for="shortcutFilter">Filter shortcuts</label>' +
          '<input type="search" id="shortcutFilter" class="shortcut-filter" placeholder="Filter shortcuts" autocomplete="off" spellcheck="false" aria-controls="shortcutList">' +
        '</div>' +
        '<ul class="shortcut-list" id="shortcutList">' +
          '<li><a class="shortcut-item" href="events-calendar">Events<span class="shortcut-hint" aria-hidden="true">Events Calendar</span></a></li>' +
          '<li><a class="shortcut-item" href="tournaments">Tournaments<span class="shortcut-hint" aria-hidden="true">Upcoming &amp; past</span></a></li>' +
          '<li><a class="shortcut-item" href="./#rules-heading">Rules<span class="shortcut-hint" aria-hidden="true">Club rules</span></a></li>' +
          '<li><button type="button" class="shortcut-item" id="shortcutTheme">Toggle Dark Mode<span class="shortcut-hint" aria-hidden="true">Shift + D</span></button></li>' +
        '</ul>' +
        '<p class="shortcut-empty" hidden>No shortcuts match.</p>' +
        '<p class="sr-only" id="shortcutResultCount" role="status" aria-live="polite" aria-atomic="true"></p>' +
        '<p class="shortcut-foot">Open: <kbd>?</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> &middot; Dark mode: <kbd>Shift</kbd> + <kbd>D</kbd> &middot; Close: <kbd>Esc</kbd></p>' +
      '</div>';
    document.body.appendChild(overlay);
    panel = overlay.querySelector(".shortcut-panel");
    filterInput = panel.querySelector(".shortcut-filter");
    emptyMessage = panel.querySelector(".shortcut-empty");
    resultCount = panel.querySelector(".shortcut-result-count, #shortcutResultCount");
    if (filterInput) filterInput.addEventListener("input", applyFilter);

    // Calendar-only shortcuts appear in the palette only on that page.
    if (document.getElementById("calendarGrid")) {
      var list = panel.querySelector(".shortcut-list");
      if (list) {
        list.insertAdjacentHTML("beforeend",
          '<li><button type="button" class="shortcut-item" id="shortcutCalToday">Today<span class="shortcut-hint" aria-hidden="true">T &middot; Calendar</span></button></li>' +
          '<li><button type="button" class="shortcut-item" id="shortcutCalMonth">Month view<span class="shortcut-hint" aria-hidden="true">M &middot; Calendar</span></button></li>' +
          '<li><button type="button" class="shortcut-item" id="shortcutCalList">List view<span class="shortcut-hint" aria-hidden="true">L &middot; Calendar</span></button></li>');
      }
      var foot = panel.querySelector(".shortcut-foot");
      if (foot) {
        foot.insertAdjacentHTML("beforeend", " &middot; Calendar: <kbd>T</kbd> Today &middot; <kbd>M</kbd> Month &middot; <kbd>L</kbd> List");
      }
    }

    overlay.addEventListener("click", function (event) {
      var target = event.target;
      if (target === overlay) {
        closePalette();
        return;
      }
      if (!target.closest) return;
      if (target.closest(".shortcut-close")) {
        closePalette();
        return;
      }
      if (target.closest("#shortcutTheme")) {
        closePalette();
        toggleTheme();
        return;
      }
      var calendarAction = target.closest("#shortcutCalToday, #shortcutCalMonth, #shortcutCalList");
      if (calendarAction) {
        var targetId = calendarAction.id === "shortcutCalToday" ? "todayBtn" : calendarAction.id === "shortcutCalMonth" ? "monthViewBtn" : "listViewBtn";
        closePalette();
        var button = document.getElementById(targetId);
        if (button) button.click();
      }
    });
  }

  function onKeydown(event) {
    if (!overlay || event.defaultPrevented) return;

    var typing = isTyping(event.target);

    if (overlay.hidden && (event.key === "Escape" || event.key === "Esc")) {
      var field = document.activeElement;
      if (field && field.matches && field.matches('input[type="search"]') && field.value) {
        event.preventDefault();
        field.value = "";
        field.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
    }

    var isShiftD = event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey &&
      (event.key === "D" || event.key === "d");
    if (isShiftD && !typing) {
      event.preventDefault();
      if (!overlay.hidden) closePalette();
      toggleTheme();
      return;
    }

    if (!overlay.hidden) {
      if (event.key === "Escape" || event.key === "Esc") {
        event.preventDefault();
        closePalette();
        return;
      }
      if (event.key === "Enter" && document.activeElement === filterInput) {
        var firstMatch = items()[0];
        if (firstMatch) {
          event.preventDefault();
          firstMatch.click();
        }
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
        var list = items();
        if (!list.length) return;
        event.preventDefault();
        var current = list.indexOf(document.activeElement);
        if (event.key === "Home") focusFrom(list, 0);
        else if (event.key === "End") focusFrom(list, list.length - 1);
        else if (event.key === "ArrowDown") focusFrom(list, current < 0 ? 0 : current + 1);
        else focusFrom(list, current < 0 ? list.length - 1 : current - 1);
        return;
      }
      if (event.key === "Tab") {
        var stops = tabbables();
        if (!stops.length) return;
        event.preventDefault();
        var at = stops.indexOf(document.activeElement);
        focusFrom(stops, event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at + 1);
        return;
      }
      return;
    }

    if (event.altKey) return;

    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !typing) {
      var search = visibleSearchInput();
      if (search) {
        event.preventDefault();
        search.focus();
        if (typeof search.select === "function") search.select();
        return;
      }
    }

    var isK = (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === "k" || event.key === "K");
    var isQuestion = event.key === "?" && !event.ctrlKey && !event.metaKey && !typing;
    if (!isK && !isQuestion) return;
    event.preventDefault();
    openPalette();
  }

  function init() {
    build();
    addFooterHint();
    document.addEventListener("keydown", onKeydown);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
