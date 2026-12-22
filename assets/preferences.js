(function () {
  "use strict";

  // Reading comfort preferences: Larger text and Reduce motion, plus the
  // footer's Clear saved settings button.
  //
  // Choices are saved in the visitor's own browser (localStorage) and applied
  // to <html> before the page paints, so there is no flash of the wrong
  // setting. The Reduce motion option adds to the device's own reduced-motion
  // setting; the device setting is always respected. Every script that
  // animates something asks window.GCCMotion instead of reading the device
  // setting alone. Clear saved settings removes every gcc-* key, resets these
  // reading controls, and sends gcc:settingscleared so the theme, calendar,
  // checklist, read-aloud and puzzle controls reset too.

  var TEXT_KEY = "gcc-text-size";
  var MOTION_KEY = "gcc-reduce-motion";
  var KEY_PREFIX = "gcc-";
  var CLEAR_EVENT = "gcc:settingscleared";
  var root = document.documentElement;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  // The choices live here too. If browser storage is blocked (private mode or
  // blocked cookies), the buttons still work for this visit even though the
  // choice cannot be saved for the next one.
  var state = { text: null, motion: null };
  var clearStatusTimer = 0;

  function load() {
    try {
      state.text = window.localStorage.getItem(TEXT_KEY);
      state.motion = window.localStorage.getItem(MOTION_KEY);
    } catch (e) { /* storage unavailable: keep the in-memory state */ }
  }

  function write(key, value) {
    if (key === TEXT_KEY) state.text = value;
    else state.motion = value;
    try {
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch (e) { /* storage unavailable, this visit keeps the choice */ }
  }

  function textLarge() {
    return state.text === "large";
  }

  function motionSaved() {
    return state.motion === "on";
  }

  function motionReduced() {
    return motionSaved() || !!(motionQuery && motionQuery.matches);
  }

  function syncAttributes() {
    if (textLarge()) root.setAttribute("data-text-size", "large");
    else root.removeAttribute("data-text-size");
    if (motionReduced()) root.setAttribute("data-reduce-motion", "true");
    else root.removeAttribute("data-reduce-motion");
  }

  function syncButtons() {
    var textBtn = document.getElementById("textSizeToggle");
    if (textBtn) textBtn.setAttribute("aria-pressed", textLarge() ? "true" : "false");
    var motionBtn = document.getElementById("reduceMotionToggle");
    if (motionBtn) motionBtn.setAttribute("aria-pressed", motionSaved() ? "true" : "false");
  }

  function notify() {
    try {
      window.dispatchEvent(new CustomEvent("gcc:preferenceschange"));
    } catch (e) { /* older browsers: scripts still check on their next action */ }
    // Text size changes alter button and tab widths. Let the scripts that
    // position a sliding thumb (calendar view switch, menu pill) remeasure.
    try {
      window.dispatchEvent(new Event("resize"));
    } catch (e2) { /* ignore */ }
  }

  // Clear saved settings removes every key this site keeps in localStorage
  // (they all start with gcc-), resets the reading choices, and tells the
  // other controls to reset. The privacy policy lists the keys.
  function clearSaved() {
    try {
      var keys = [];
      for (var i = 0; i < window.localStorage.length; i++) {
        var key = window.localStorage.key(i);
        if (key && key.indexOf(KEY_PREFIX) === 0) keys.push(key);
      }
      for (var j = 0; j < keys.length; j++) window.localStorage.removeItem(keys[j]);
    } catch (e) { /* storage unavailable: still reset this visit below */ }

    state.text = null;
    state.motion = null;
    syncAttributes();
    syncButtons();
    try {
      window.dispatchEvent(new CustomEvent(CLEAR_EVENT));
    } catch (e2) { /* older browsers: scripts still check on their next action */ }
    notify();

    var statusEl = document.getElementById("settingsClearStatus");
    if (statusEl) {
      window.clearTimeout(clearStatusTimer);
      statusEl.textContent = "";
      // Fill the live region on the next tick so a repeated message is read again.
      clearStatusTimer = window.setTimeout(function () {
        statusEl.textContent = "Saved settings cleared in this browser.";
      }, 30);
    }
  }

  function init() {
    syncAttributes();
    syncButtons();

    var textBtn = document.getElementById("textSizeToggle");
    if (textBtn) {
      textBtn.addEventListener("click", function () {
        write(TEXT_KEY, textLarge() ? null : "large");
        syncAttributes();
        syncButtons();
        notify();
      });
    }

    var motionBtn = document.getElementById("reduceMotionToggle");
    if (motionBtn) {
      motionBtn.addEventListener("click", function () {
        write(MOTION_KEY, motionSaved() ? null : "on");
        syncAttributes();
        syncButtons();
        notify();
      });
    }

    var clearBtn = document.getElementById("clearSavedSettings");
    if (clearBtn) {
      clearBtn.addEventListener("click", clearSaved);
    }

    // Follow a device reduced-motion change while the page is open. A saved
    // "on" choice keeps the setting on either way.
    if (motionQuery) {
      var onSystemChange = function () {
        syncAttributes();
      };
      if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", onSystemChange);
      } else if (typeof motionQuery.addListener === "function") {
        motionQuery.addListener(onSystemChange);
      }
    }
  }

  // Apply before the stylesheet paints (this script runs in <head>).
  load();
  syncAttributes();

  window.GCCMotion = {
    reduced: motionReduced,
    saved: motionSaved,
    onChange: function (callback) {
      window.addEventListener("gcc:preferenceschange", callback);
    }
  };

  // The device setting turns cross-page view transitions off in CSS. When the
  // visitor turns the footer option on instead, cancel the transition from
  // script so pages still swap at once.
  function skipViewTransition(event) {
    if (!event.viewTransition || !motionReduced()) return;
    try {
      event.viewTransition.skipTransition();
    } catch (e) { /* older browsers */ }
  }
  window.addEventListener("pagereveal", skipViewTransition);
  window.addEventListener("pageswap", skipViewTransition);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
