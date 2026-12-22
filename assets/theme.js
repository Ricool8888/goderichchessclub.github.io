(function () {
  "use strict";

  // Theme control: cycles Auto -> Light -> Dark -> Auto. Auto follows the
  // device's light/dark setting and updates when the device changes. Light
  // and Dark are saved choices. The inline script in each page's <head>
  // applies the saved choice (or the device setting for Auto) before paint.

  var STORAGE_KEY = "gcc-theme";
  var MODE_LABELS = { auto: "Auto", light: "Light", dark: "Dark" };
  var systemQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
  var currentMode = "auto";
  var morphTimer = 0;

  function getStoredMode() {
    try {
      var saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "auto") return saved;
    } catch (e) { /* storage unavailable, ignore */ }
    return "auto";
  }

  function storeMode(mode) {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch (e) { /* storage unavailable, ignore */ }
  }

  function systemTheme() {
    return systemQuery && systemQuery.matches ? "light" : "dark";
  }

  function effectiveTheme(mode) {
    return mode === "auto" ? systemTheme() : mode;
  }

  function nextMode(mode) {
    if (mode === "auto") return "light";
    if (mode === "light") return "dark";
    return "auto";
  }

  // Matches --navy-950: the header colour, which is what the phone's browser
  // bar paints, in both themes.
  var THEME_COLORS = { dark: "#221246", light: "#ffffff" };

  function applyTheme(theme) {
    if (theme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }

    // Keep the mobile browser chrome in step with the page, not just the
    // stylesheet.
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", THEME_COLORS[theme === "light" ? "light" : "dark"]);
    }
  }

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // The active icon turns and settles once the new theme is in place.
  function playIconMorph(toggle) {
    if (!toggle || prefersReducedMotion()) return;
    toggle.classList.remove("theme-icon-morph");
    // Restart the animation when the visitor clicks again before it ends.
    void toggle.offsetWidth;
    toggle.classList.add("theme-icon-morph");
    window.clearTimeout(morphTimer);
    morphTimer = window.setTimeout(function () {
      toggle.classList.remove("theme-icon-morph");
    }, 600);
  }

  function updateToggle(toggle, mode) {
    toggle.setAttribute("data-mode", mode);
    toggle.setAttribute("aria-label", "Theme: " + MODE_LABELS[mode] + " mode");
    toggle.removeAttribute("aria-pressed");
    document.documentElement.setAttribute("data-theme-mode", mode);
  }

  function setMode(next, toggle) {
    currentMode = next;
    applyTheme(effectiveTheme(next));
    storeMode(next);
    updateToggle(toggle, next);
  }

  function cycleTheme(toggle, event) {
    var next = nextMode(currentMode);
    var root = document.documentElement;

    // Older browsers, and visitors who ask for reduced motion, switch the
    // theme at once without the circular wipe.
    if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) {
      setMode(next, toggle);
      playIconMorph(toggle);
      return;
    }
    if (root.classList.contains("theme-wiping")) return;

    var rect = toggle.getBoundingClientRect();
    var hasPoint = event && (event.clientX || event.clientY);
    var x = hasPoint ? event.clientX : rect.left + rect.width / 2;
    var y = hasPoint ? event.clientY : rect.top + rect.height / 2;
    var radius = Math.ceil(Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ));

    root.style.setProperty("--theme-wipe-x", x + "px");
    root.style.setProperty("--theme-wipe-y", y + "px");
    root.style.setProperty("--theme-wipe-r", radius + "px");
    root.classList.add("theme-wiping");

    var transition;
    try {
      transition = document.startViewTransition(function () {
        setMode(next, toggle);
      });
    } catch (e) {
      root.classList.remove("theme-wiping");
      setMode(next, toggle);
      playIconMorph(toggle);
      return;
    }

    transition.finished.finally(function () {
      root.classList.remove("theme-wiping");
      playIconMorph(toggle);
    });
  }

  function init() {
    var toggle = document.getElementById("themeToggle");
    if (!toggle) return;

    currentMode = getStoredMode();
    applyTheme(effectiveTheme(currentMode));
    updateToggle(toggle, currentMode);

    toggle.addEventListener("click", function (event) {
      cycleTheme(toggle, event);
    });

    // Clear saved settings in the footer empties storage, so return to Auto
    // without writing a new choice.
    window.addEventListener("gcc:settingscleared", function () {
      currentMode = "auto";
      applyTheme(effectiveTheme(currentMode));
      updateToggle(toggle, currentMode);
    });

    // While Auto is selected, follow device changes at once (no wipe).
    if (systemQuery) {
      var onSystemChange = function () {
        if (currentMode === "auto") applyTheme(systemTheme());
      };
      if (typeof systemQuery.addEventListener === "function") {
        systemQuery.addEventListener("change", onSystemChange);
      } else if (typeof systemQuery.addListener === "function") {
        systemQuery.addListener(onSystemChange);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
