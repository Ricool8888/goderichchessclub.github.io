(function () {
  "use strict";

  // Home page welcome panel: switches between the New to the Club? guide and
  // the Parents & Youth guide. The markup works without this script - both
  // panels simply stay visible - and the script hides the panel that is not
  // selected and draws the sliding gold thumb.
  //
  // The open panel is kept in the page address as ?tab=parents (New to the
  // Club? removes the parameter). Old #new-to-the-club and #parents-and-youth
  // links still open their guide and are tidied to the query form.

  var state = { activeTab: "new" };
  var TAB_NAMES = ["new", "parents"];
  var PANEL_IDS = { new: "homePanelNew", parents: "homePanelParents" };
  var LEGACY_HASHES = { "new-to-the-club": "new", "parents-and-youth": "parents" };
  var tabRow = null;
  var tabThumb = null;
  var tabs = [];

  function isTabName(name) {
    return TAB_NAMES.indexOf(name) !== -1;
  }

  function tabFromHash(hash) {
    var key = String(hash || "").replace(/^#/, "");
    return LEGACY_HASHES[key] || null;
  }

  function tabFromLocation() {
    var params = new URLSearchParams(window.location.search);
    var tab = params.get("tab");
    if (!isTabName(tab)) {
      tab = tabFromHash(window.location.hash) || "new";
    }
    return tab;
  }

  function selectTab(name) {
    if (!isTabName(name)) name = "new";
    state.activeTab = name;

    tabs.forEach(function (btn) {
      var isActive = btn.getAttribute("data-home-tab") === name;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
      btn.tabIndex = isActive ? 0 : -1;
    });

    TAB_NAMES.forEach(function (key) {
      var panel = document.getElementById(PANEL_IDS[key]);
      if (panel) panel.hidden = key !== name;
    });

    updateTabThumb();
  }

  function tabUrl(name) {
    var params = new URLSearchParams(window.location.search);
    if (name === "new") params.delete("tab");
    else params.set("tab", name);

    var hash = window.location.hash;
    if (tabFromHash(hash)) hash = "";
    var query = params.toString();
    return window.location.pathname + (query ? "?" + query : "") + hash;
  }

  function writeTabUrl(name, push) {
    var next = tabUrl(name);
    var current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    try {
      if (push && window.history && window.history.pushState) {
        window.history.pushState({ homeTab: name }, "", next);
      } else if (window.history && window.history.replaceState) {
        window.history.replaceState({ homeTab: name }, "", next);
      }
    } catch (e) { /* history unavailable, ignore */ }
    if (window.GCCPrint && window.GCCPrint.updateAddress) window.GCCPrint.updateAddress();
  }

  function updateTabThumb() {
    if (!tabThumb || !tabRow) return;
    var active = tabRow.querySelector(".tab-btn.active");
    if (!active || !active.offsetWidth) {
      tabThumb.classList.remove("is-visible");
      return;
    }
    tabThumb.style.width = active.offsetWidth + "px";
    tabThumb.style.height = active.offsetHeight + "px";
    tabThumb.style.transform = "translate3d(" + active.offsetLeft + "px, " + active.offsetTop + "px, 0)";
    tabThumb.classList.add("is-visible");
  }

  function setupTabThumb() {
    tabRow = document.querySelector(".welcome-tabs");
    if (!tabRow) return;
    tabRow.classList.add("has-thumb");
    tabThumb = document.createElement("span");
    tabThumb.className = "tab-thumb";
    tabThumb.setAttribute("aria-hidden", "true");
    tabRow.insertBefore(tabThumb, tabRow.firstChild);
    updateTabThumb();
    // Only glide after the first position is set, so the thumb does not slide
    // in from the corner on page load.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (tabThumb) tabThumb.classList.add("is-ready");
      });
    });
    window.addEventListener("resize", updateTabThumb);
    if (window.ResizeObserver) new ResizeObserver(updateTabThumb).observe(tabRow);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateTabThumb);
  }

  function scrollToWelcome() {
    // A shared or old hash link should land on the welcome panel, not at the
    // top of the page with the guide below the fold. Wait a frame so the panel
    // is shown and laid out first.
    var section = document.getElementById("new-to-the-club");
    if (!section || typeof section.scrollIntoView !== "function") return;
    window.requestAnimationFrame(function () {
      try {
        section.scrollIntoView({ block: "start", behavior: "instant" });
      } catch (e) {
        try { section.scrollIntoView(true); } catch (e2) {}
      }
    });
  }

  function init() {
    tabRow = document.querySelector(".welcome-tabs");
    tabs = tabRow ? Array.prototype.slice.call(tabRow.querySelectorAll(".tab-btn")) : [];
    if (!tabRow || tabs.length !== TAB_NAMES.length) return;

    setupTabThumb();

    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-home-tab");
        if (name !== state.activeTab) selectTab(name);
        writeTabUrl(name, true);
      });
    });

    // Arrow keys (and Home / End) move between the two tabs; Enter and
    // Space are already handled by the buttons themselves.
    tabRow.addEventListener("keydown", function (event) {
      var keys = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"];
      if (keys.indexOf(event.key) === -1) return;
      var index = tabs.indexOf(document.activeElement);
      if (index === -1) return;
      event.preventDefault();

      var next = index;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else next = tabs.length - 1;

      tabs[next].focus();
      tabs[next].click();
    });

    window.addEventListener("popstate", function () {
      selectTab(tabFromLocation());
      if (window.GCCPrint && window.GCCPrint.updateAddress) window.GCCPrint.updateAddress();
    });
    window.addEventListener("hashchange", function () {
      var hashTab = tabFromHash(window.location.hash);
      if (hashTab) {
        selectTab(hashTab);
        writeTabUrl(hashTab, false);
        scrollToWelcome();
      }
    });

    var params = new URLSearchParams(window.location.search);
    var queryTab = params.get("tab");
    var hashTab = tabFromHash(window.location.hash);
    var openedByLink = (isTabName(queryTab) && queryTab !== "new") || !!hashTab;
    var initialTab = tabFromLocation();
    selectTab(initialTab);
    if (hashTab) {
      // Tidy an old hash link into the query-string form.
      writeTabUrl(initialTab, false);
    }
    if (openedByLink) scrollToWelcome();
  }

  init();
})();
