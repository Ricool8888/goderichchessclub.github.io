(function () {
  "use strict";

  // The cards themselves are written into tournaments.html from
  // assets/tournaments.json by scripts/render-tournaments.mjs, so the page
  // works without this script. All that is left here is choosing which list
  // the tabs show, and the "Add to Calendar" buttons.
  var state = {
    activeTab: "upcoming"
  };

  var tabRow = null;
  var tabThumb = null;

  function render() {
    var panel = document.getElementById("tournamentGrid");
    var firstSteps = document.getElementById("firstTournament");
    var showFirst = state.activeTab === "first";

    if (panel) panel.hidden = showFirst;
    if (firstSteps) firstSteps.hidden = !showFirst;

    ["upcoming", "completed"].forEach(function (status) {
      var list = document.getElementById(status + "List");
      if (list) list.hidden = showFirst || state.activeTab !== status;
    });
  }

  // The active tab is kept in the query string (e.g. tournaments?tab=first)
  // so the browser's Back/Forward buttons and shared links return to the same
  // tab. Old hash links such as tournaments#first still work.
  function selectTab(name) {
    var tabs = document.querySelectorAll(".tab-btn");
    var match = null;
    tabs.forEach(function (b) { if (b.getAttribute("data-tab") === name) match = b; });
    if (!match) match = tabs[0];

    tabs.forEach(function (b) {
      var isActive = b === match;
      b.classList.toggle("active", isActive);
      b.setAttribute("aria-selected", isActive ? "true" : "false");
      // Roving tabindex: Tab reaches the tab row once, arrow keys move
      // between the tabs, as the ARIA tabs pattern expects.
      b.tabIndex = isActive ? 0 : -1;
    });

    // Both "Upcoming" and "Past Results" use the same panel, so its
    // accessible name follows whichever tab is selected.
    var panel = document.getElementById("tournamentGrid");
    if (panel && match.id) panel.setAttribute("aria-labelledby", match.id);

    state.activeTab = match.getAttribute("data-tab");
    render();
    updateTabThumb();
  }

  function isTabName(name) {
    return name === "upcoming" || name === "completed" || name === "first";
  }

  // The chosen tab lives in the query string (?tab=completed or ?tab=first).
  // Old shared links that used the hash (#completed, #first) still work and
  // are rewritten to the query form on load.
  function tabFromLocation() {
    var params = new URLSearchParams(window.location.search);
    var tab = params.get("tab");
    if (!isTabName(tab)) {
      var hash = window.location.hash.replace(/^#/, "");
      tab = isTabName(hash) ? hash : "upcoming";
    }
    return tab === "completed" || tab === "first" ? tab : "upcoming";
  }

  function tabUrl(name) {
    var params = new URLSearchParams(window.location.search);
    if (name === "upcoming") params.delete("tab");
    else params.set("tab", name);

    var hash = window.location.hash;
    if (isTabName(hash.replace(/^#/, ""))) hash = "";
    var query = params.toString();
    return window.location.pathname + (query ? "?" + query : "") + hash;
  }

  function writeTabUrl(name, push) {
    var next = tabUrl(name);
    var current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    if (push && window.history && window.history.pushState) {
      window.history.pushState({ tournamentTab: name }, "", next);
    } else if (window.history && window.history.replaceState) {
      window.history.replaceState({ tournamentTab: name }, "", next);
    }
  }

  // Each button carries the details the .ics file needs in data attributes,
  // so the calendar file can still be built without loading the JSON again.
  function initCalendarButtons() {
    document.querySelectorAll(".tournament-links .btn-calendar").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!window.GCCCalendar) return;

        var data = btn.dataset;
        window.GCCCalendar.downloadICS({
          uid: data.icsId,
          title: data.icsTitle,
          description: data.icsDescription,
          location: data.icsLocation,
          startDate: data.icsStartDate,
          endDate: data.icsEndDate,
          startTime: data.icsStartTime,
          endTime: data.icsEndTime
        }, data.icsId + ".ics");
      });
    });
  }

  // A tournament moves from Upcoming to Past on the day after it ends. The
  // cards are rebuilt from assets/tournaments.json on every deploy, but a
  // visitor can arrive before the next deploy, so the same rule runs here.
  // The card carries its own dates, so nothing has to be fetched.
  function moveFinishedCards() {
    var upcomingList = document.getElementById("upcomingList");
    var completedList = document.getElementById("completedList");
    if (!upcomingList || !completedList) return;

    var today = new Date().toISOString().slice(0, 10);
    var moved = 0;

    Array.prototype.slice.call(upcomingList.querySelectorAll(".tournament-card")).forEach(function (card) {
      var end = card.getAttribute("data-end-date") || card.getAttribute("data-date");
      if (!end || end >= today) return;

      card.setAttribute("data-status", "completed");

      var pill = card.querySelector(".status-pill");
      if (pill) {
        pill.className = "status-pill completed";
        pill.textContent = "Completed";
      }

      // A finished tournament has no registration left to add to a calendar.
      var calendarBtn = card.querySelector(".btn-calendar");
      if (calendarBtn) calendarBtn.remove();

      // Past results read newest first, so the card goes above the others.
      var firstCard = completedList.querySelector(".tournament-card");
      completedList.insertBefore(card, firstCard || null);
      moved += 1;
    });

    if (!moved) return;

    var completedEmpty = completedList.querySelector(".empty-state");
    if (completedEmpty) completedEmpty.remove();

    if (!upcomingList.querySelector(".tournament-card")) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No upcoming tournaments scheduled yet - check back soon.";
      upcomingList.appendChild(empty);
    }
  }

  // Show how many cards sit behind each list, and give each tab a full
  // accessible name that includes its count.
  function updateCounts() {
    [
      ["upcoming", "tabUpcoming", "#upcomingList"],
      ["completed", "tabCompleted", "#completedList"]
    ].forEach(function (entry) {
      var btn = document.getElementById(entry[1]);
      var list = document.querySelector(entry[2]);
      if (!btn || !list) return;
      var base = btn.getAttribute("data-label");
      if (!base) {
        base = btn.textContent.trim();
        btn.setAttribute("data-label", base);
      }
      var count = list.querySelectorAll(".tournament-card").length;
      var badge = btn.querySelector(".tab-count");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "tab-count";
        badge.setAttribute("aria-hidden", "true");
        btn.appendChild(badge);
      }
      badge.textContent = count;
      btn.setAttribute("aria-label", base + ", " + count + (count === 1 ? " tournament" : " tournaments"));
    });
    updateTabThumb();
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
    tabRow = document.querySelector(".tab-row");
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

  function init() {
    setupTabThumb();
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-tab");
        if (name === state.activeTab) return;
        selectTab(name);
        writeTabUrl(name, true);
      });
    });

    // Arrow keys (and Home/End) move between tabs; Enter/Space is already
    // handled by the buttons themselves.
    if (tabRow) {
      tabRow.addEventListener("keydown", function (e) {
        var keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
        if (keys.indexOf(e.key) === -1) return;

        var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab-btn"));
        var index = tabs.indexOf(document.activeElement);
        if (index === -1) return;

        e.preventDefault();

        var next = index;
        if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else next = tabs.length - 1;

        tabs[next].focus();
        tabs[next].click();
      });
    }

    window.addEventListener("popstate", function () {
      selectTab(tabFromLocation());
    });
    window.addEventListener("hashchange", function () {
      if (isTabName(window.location.hash.replace(/^#/, ""))) selectTab(tabFromLocation());
    });

    moveFinishedCards();
    updateCounts();
    initCalendarButtons();
    var initialTab = tabFromLocation();
    selectTab(initialTab);
    // Tidy old hash links (#first, #completed) into the query-string form.
    if (isTabName(window.location.hash.replace(/^#/, ""))) writeTabUrl(initialTab, false);
  }

  // This script is the last thing on the page, so the tabs and both lists
  // already exist. Running now (rather than waiting for DOMContentLoaded)
  // hides the list that is not selected before the page paints, which is why
  // both lists can safely ship visible for visitors without JavaScript.
  init();
})();
