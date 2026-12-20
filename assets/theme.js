(function () {
  "use strict";

  var STORAGE_KEY = "gcc-theme";
  var morphTimer = 0;

  function getStoredTheme() {
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function storeTheme(theme) {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) { /* storage unavailable, ignore */ }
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
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // The sun and moon icons turn and settle once the new theme is in place.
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

  function setTheme(next, toggle) {
    applyTheme(next);
    storeTheme(next);
    toggle.setAttribute("aria-pressed", next === "light" ? "true" : "false");
  }

  function toggleTheme(toggle, event) {
    var isLight = document.documentElement.getAttribute("data-theme") === "light";
    var next = isLight ? "dark" : "light";
    var root = document.documentElement;

    // Older browsers, and visitors who ask for reduced motion, switch the
    // theme at once without the circular wipe.
    if (typeof document.startViewTransition !== "function" || prefersReducedMotion()) {
      setTheme(next, toggle);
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
        setTheme(next, toggle);
      });
    } catch (e) {
      root.classList.remove("theme-wiping");
      setTheme(next, toggle);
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

    toggle.addEventListener("click", function (event) {
      toggleTheme(toggle, event);
    });

    // Reflect whatever theme is already active (set by the inline
    // head script before the page painted - a saved choice, or the system
    // light/dark setting on a first visit) in the button's state.
    var current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    toggle.setAttribute("aria-pressed", current === "light" ? "true" : "false");
    applyTheme(current);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
