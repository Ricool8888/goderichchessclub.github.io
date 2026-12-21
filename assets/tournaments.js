(function () {
  "use strict";

  // The cards themselves are written into tournaments.html from
  // assets/tournaments.json by scripts/render-tournaments.mjs, so the page
  // works without this script. All that is left here is choosing which list
  // the tabs show, the "Add to Calendar" buttons, shareable card links and
  // the Copy link button on each card.
  var state = {
    activeTab: "upcoming"
  };

  var TAB_ORDER = ["upcoming", "completed", "first"];
  var tabRow = null;
  var tabThumb = null;

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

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

  // A card link looks like /tournaments#tournament-trn-... . It works from
  // any page and on a fresh load: the card is in one of the two lists, and
  // that list's tab is selected before the card is scrolled into view.
  function cardFromHash() {
    var match = /^#(tournament-[A-Za-z0-9_-]+)$/.exec(window.location.hash);
    if (!match) return null;
    var card = document.getElementById(match[1]);
    if (!card || !card.classList || !card.classList.contains("tournament-card")) return null;
    return card;
  }

  function tabForCard(card) {
    var list = card.closest ? card.closest(".tournament-grid") : null;
    return list && list.id === "completedList" ? "completed" : "upcoming";
  }

  function scrollToCard(card) {
    window.requestAnimationFrame(function () {
      try {
        card.scrollIntoView({
          block: "start",
          behavior: prefersReducedMotion() ? "auto" : "smooth"
        });
      } catch (e) {
        card.scrollIntoView();
      }
    });
  }

  function flashCard(card) {
    if (!card) return;
    card.classList.remove("is-linked");
    void card.offsetWidth;
    card.classList.add("is-linked");
    window.clearTimeout(card._linkedFlashTimer);
    card._linkedFlashTimer = window.setTimeout(function () {
      card.classList.remove("is-linked");
    }, 1800);
  }

  // The chosen tab lives in the query string (?tab=completed or ?tab=first).
  // Old shared links that used the hash (#completed, #first) still work and
  // are rewritten to the query form on load. keepHash preserves a card hash
  // (#tournament-...) instead of turning it into a tab.
  function tabFromLocation() {
    var params = new URLSearchParams(window.location.search);
    var tab = params.get("tab");
    if (!isTabName(tab)) {
      var hash = window.location.hash.replace(/^#/, "");
      tab = isTabName(hash) ? hash : "upcoming";
    }
    return tab === "completed" || tab === "first" ? tab : "upcoming";
  }

  function tabUrl(name, keepHash) {
    var params = new URLSearchParams(window.location.search);
    if (name === "upcoming") params.delete("tab");
    else params.set("tab", name);

    var hash = window.location.hash;
    if (!keepHash) {
      var bare = hash.replace(/^#/, "");
      if (isTabName(bare) || bare.indexOf("tournament-") === 0) hash = "";
    }
    var query = params.toString();
    return window.location.pathname + (query ? "?" + query : "") + hash;
  }

  function writeTabUrl(name, push, keepHash) {
    var next = tabUrl(name, keepHash);
    var current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    if (push && window.history && window.history.pushState) {
      window.history.pushState({ tournamentTab: name }, "", next);
    } else if (window.history && window.history.replaceState) {
      window.history.replaceState({ tournamentTab: name }, "", next);
    }
  }

  // A copied card link always opens the right list. Only ?tab=completed is
  // needed (Upcoming is the default when no tab is present).
  function copyUrlForCard(card) {
    var tab = tabForCard(card);
    var params = new URLSearchParams(window.location.search);
    if (tab === "completed") params.set("tab", "completed");
    else params.delete("tab");
    var query = params.toString();
    return window.location.origin + window.location.pathname + (query ? "?" + query : "") + "#" + card.id;
  }

  function initCopyLinkButtons() {
    var cards = document.querySelectorAll(".tournament-card");
    Array.prototype.forEach.call(cards, function (card) {
      if (!card.id || card.querySelector(".btn-copy-link")) return;

      var links = card.querySelector(".tournament-links");
      if (!links) {
        links = document.createElement("div");
        links.className = "tournament-links";
        var host = card.querySelector(".tournament-body-top");
        var body = host ? host.parentNode : card;
        body.appendChild(links);
      }

      var titleEl = card.querySelector(".tournament-title");
      var title = titleEl ? titleEl.textContent.trim() : "this tournament";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-copy-link";
      btn.setAttribute("aria-label", "Copy link to " + title);
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>' +
          '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>' +
        '</svg>' +
        '<span class="btn-copy-link-text">Copy link</span>';

      var label = btn.querySelector(".btn-copy-link-text");
      var resetTimer = 0;

      function markCopied() {
        btn.classList.add("is-copied");
        if (label) label.textContent = "Link copied!";
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(function () {
          btn.classList.remove("is-copied");
          if (label) label.textContent = "Copy link";
        }, 1600);
      }

      btn.addEventListener("click", function () {
        var url = copyUrlForCard(card);
        var share = window.GCCShare;
        if (!share || !share.copyLink) return;
        share.copyLink(url, function () {
          markCopied();
          if (share.showToast) share.showToast("Link copied to clipboard!");
        }, function () {
          if (share.showToast) share.showToast("Could not copy. Select the address bar and copy it.");
        });
      });

      links.appendChild(btn);
    });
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

  // Touch swipe between Upcoming, Past Results and Your First Tournament.
  // Dragging follows the finger, resists at the first and last tab, and snaps
  // to the nearest tab on release. The tab buttons, arrow keys and page address
  // keep working as before. Reduced-motion visitors switch without the slide.
  function visibleTournamentPanel() {
    return state.activeTab === "first"
      ? document.getElementById("firstTournament")
      : document.getElementById("tournamentGrid");
  }

  function tabNeighbor(dx) {
    var index = TAB_ORDER.indexOf(state.activeTab);
    var next = index + (dx < 0 ? 1 : -1);
    return next >= 0 && next < TAB_ORDER.length ? TAB_ORDER[next] : null;
  }

  function swipeToTab(name, direction) {
    selectTab(name);
    writeTabUrl(name, true, false);
    var panel = visibleTournamentPanel();
    if (!panel || prefersReducedMotion()) return;
    var cls = direction === "next" ? "tournament-swipe-next" : "tournament-swipe-prev";
    panel.classList.remove("tournament-swipe-next", "tournament-swipe-prev");
    void panel.offsetWidth;
    panel.classList.add(cls);
    var clear = function () {
      panel.classList.remove(cls);
      panel.removeEventListener("animationend", clear);
    };
    panel.addEventListener("animationend", clear);
    window.setTimeout(clear, 420);
  }

  function setupSwipe() {
    var surfaces = [document.getElementById("tournamentGrid"), document.getElementById("firstTournament")];
    surfaces.forEach(function (surface) {
      if (!surface) return;
      var startX = null;
      var startY = null;
      var lastDx = 0;
      var lastDy = 0;
      var active = false;
      var suppressClick = false;
      var suppressTimer = 0;

      function cleanup() {
        startX = null;
        startY = null;
        lastDx = 0;
        lastDy = 0;
        active = false;
        surface.classList.remove("is-swiping");
      }

      function snapBack() {
        if (prefersReducedMotion()) {
          surface.style.transform = "";
          return;
        }
        surface.classList.add("is-snapping");
        surface.style.transform = "";
        window.setTimeout(function () { surface.classList.remove("is-snapping"); }, 340);
      }

      surface.addEventListener("touchstart", function (event) {
        if (event.touches.length !== 1) { cleanup(); snapBack(); return; }
        if (event.target.closest && event.target.closest("input, select, textarea, [role='tab']")) {
          cleanup();
          return;
        }
        window.clearTimeout(suppressTimer);
        startX = event.touches[0].clientX;
        startY = event.touches[0].clientY;
        lastDx = 0;
        lastDy = 0;
        active = false;
        surface.classList.remove("is-snapping");
      }, { passive: true });

      surface.addEventListener("touchmove", function (event) {
        if (startX === null || event.touches.length !== 1) return;
        var dx = event.touches[0].clientX - startX;
        var dy = event.touches[0].clientY - startY;
        lastDx = dx;
        lastDy = dy;
        if (!active) {
          if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy) * 1.1) return;
          active = true;
          if (prefersReducedMotion()) return;
          surface.classList.add("is-swiping");
        }
        if (prefersReducedMotion()) return;
        if (event.cancelable) event.preventDefault();
        var target = tabNeighbor(dx);
        var shift = dx;
        if (!target) {
          shift = dx * 0.22; // edge resistance at the first and last tab
        } else {
          var limit = Math.max(70, surface.offsetWidth * 0.45);
          shift = Math.max(-limit, Math.min(limit, dx * 0.7));
        }
        surface.style.transform = "translate3d(" + shift + "px, 0, 0)";
      }, { passive: false });

      function finishSwipe(event, cancelled) {
        if (startX === null) return;
        var wasActive = active;
        var dx = lastDx;
        var dy = lastDy;
        cleanup();
        if (!wasActive) return;
        if (event.cancelable) event.preventDefault();
        suppressClick = true;
        window.clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(function () { suppressClick = false; }, 450);
        var threshold = Math.min(80, Math.max(44, surface.offsetWidth * 0.12));
        var target = !cancelled && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.2 ? tabNeighbor(dx) : null;
        snapBack();
        if (target) swipeToTab(target, dx < 0 ? "next" : "prev");
      }

      surface.addEventListener("touchend", function (event) { finishSwipe(event, false); }, { passive: false });
      surface.addEventListener("touchcancel", function (event) { finishSwipe(event, true); }, { passive: false });

      // A swipe that starts on a card link must not follow the link on release.
      surface.addEventListener("click", function (event) {
        if (!suppressClick) return;
        event.preventDefault();
        event.stopPropagation();
        suppressClick = false;
      }, true);
    });
  }

  function handleLinkedCard(shouldScroll) {
    var card = cardFromHash();
    if (!card) return false;
    var tab = tabForCard(card);
    selectTab(tab);
    writeTabUrl(tab, false, true);
    if (shouldScroll) {
      scrollToCard(card);
      flashCard(card);
    }
    return true;
  }

  function init() {
    setupTabThumb();
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var name = btn.getAttribute("data-tab");
        if (name !== state.activeTab) selectTab(name);
        // A normal tab click leaves any linked-card hash behind.
        writeTabUrl(name, true, false);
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
      if (!handleLinkedCard(true)) selectTab(tabFromLocation());
    });
    window.addEventListener("hashchange", function () {
      var bare = window.location.hash.replace(/^#/, "");
      if (isTabName(bare)) {
        selectTab(tabFromLocation());
        return;
      }
      handleLinkedCard(true);
    });

    moveFinishedCards();
    initCopyLinkButtons();
    updateTabThumb();
    initCalendarButtons();
    setupSwipe();

    var linkedCard = cardFromHash();
    var initialTab = linkedCard ? tabForCard(linkedCard) : tabFromLocation();
    selectTab(initialTab);
    if (linkedCard) {
      // Keep the card hash and make sure the query string matches its tab.
      writeTabUrl(initialTab, false, true);
      scrollToCard(linkedCard);
      flashCard(linkedCard);
    } else if (isTabName(window.location.hash.replace(/^#/, ""))) {
      // Tidy old hash links (#first, #completed) into the query-string form.
      writeTabUrl(initialTab, false, false);
    }
  }

  // This script is the last thing on the page, so the tabs and both lists
  // already exist. Running now (rather than waiting for DOMContentLoaded)
  // hides the list that is not selected before the page paints, which is why
  // both lists can safely ship visible for visitors without JavaScript.
  init();
})();
