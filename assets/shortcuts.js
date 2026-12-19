(function () {
  "use strict";

  // Keyboard shortcut palette: press ? or Ctrl/Cmd + K to open a small menu
  // that jumps to Events, Tournaments or Rules, or switches the theme.
  // Escape closes it, arrow keys move through the items and Tab stays inside
  // the menu. Shortcuts are ignored while typing in a field.

  var overlay = null;
  var panel = null;
  var lastFocus = null;

  function isTyping(target) {
    if (!target || !target.tagName) return false;
    if (target.isContentEditable) return true;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function items() {
    return panel ? Array.prototype.slice.call(panel.querySelectorAll(".shortcut-item")) : [];
  }

  function tabbables() {
    return panel ? Array.prototype.slice.call(panel.querySelectorAll(".shortcut-item, .shortcut-close")) : [];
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
    focusFrom(items(), 0);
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
        '<ul class="shortcut-list">' +
          '<li><a class="shortcut-item" href="events-calendar">Events<span class="shortcut-hint" aria-hidden="true">Events Calendar</span></a></li>' +
          '<li><a class="shortcut-item" href="tournaments">Tournaments<span class="shortcut-hint" aria-hidden="true">Upcoming &amp; past</span></a></li>' +
          '<li><a class="shortcut-item" href="./#rules-heading">Rules<span class="shortcut-hint" aria-hidden="true">Club rules</span></a></li>' +
          '<li><button type="button" class="shortcut-item" id="shortcutTheme">Toggle Dark Mode<span class="shortcut-hint" aria-hidden="true">Light / dark theme</span></button></li>' +
        '</ul>' +
        '<p class="shortcut-foot">Press <kbd>?</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> to open, <kbd>Esc</kbd> to close.</p>' +
      '</div>';
    document.body.appendChild(overlay);
    panel = overlay.querySelector(".shortcut-panel");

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
        var toggle = document.getElementById("themeToggle");
        if (toggle) toggle.click();
      }
    });
  }

  function onKeydown(event) {
    if (!overlay) return;

    if (!overlay.hidden) {
      if (event.key === "Escape" || event.key === "Esc") {
        event.preventDefault();
        closePalette();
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

    if (event.defaultPrevented || event.altKey) return;
    var typing = isTyping(event.target);
    var isK = (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === "k" || event.key === "K");
    var isQuestion = event.key === "?" && !event.ctrlKey && !event.metaKey && !typing;
    if (!isK && !isQuestion) return;
    event.preventDefault();
    openPalette();
  }

  function init() {
    build();
    document.addEventListener("keydown", onKeydown);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
