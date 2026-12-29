(function () {
  "use strict";

  // Site search and keyboard shortcuts: press ? or Ctrl/Cmd + K to open.
  // The filter box narrows the quick shortcuts and searches the offline site
  // index (pages, FAQ, events, closures, news, tournaments and books). Escape closes the panel,
  // arrow keys move through the visible items, Enter opens the first match
  // and Tab stays inside it. Shift + D changes the theme directly. On pages
  // with a page search box, / focuses that box; on other pages / opens this
  // panel so visitors can search the whole site. A "Search & shortcuts"
  // button and hint are added to the footer.

  var overlay = null;
  var panel = null;
  var lastFocus = null;
  var filterInput = null;
  var emptyMessage = null;
  var resultCount = null;
  var searchResults = null;
  var liveSearch = null;
  var searchIndex = null;
  var searchPromise = null;
  var searchError = false;
  // Error pages have no canonical link and can be served at any address, so
  // their links and search index need root-absolute paths.
  var ROOT = document.querySelector('link[rel="canonical"]') ? "" : "/";

  var SEARCH_GROUPS = [
    ["page", "Pages"],
    ["event", "Events"],
    ["closure", "Closures"],
    ["faq", "FAQ"],
    ["post", "News"],
    ["tournament", "Tournaments"],
    ["book", "Books"]
  ];

  function isTyping(target) {
    if (!target || !target.tagName) return false;
    if (target.isContentEditable) return true;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function visibleSearchInput() {
    var inputs = document.querySelectorAll('input[type="search"]');
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].getClientRects().length) return inputs[i];
    }
    return null;
  }

  function allQuickItems() {
    return panel ? Array.prototype.slice.call(panel.querySelectorAll(".shortcut-item")) : [];
  }

  function visibleQuickCount() {
    return allQuickItems().filter(function (item) { return !item.hidden; }).length;
  }

  function items() {
    if (!panel) return [];
    return Array.prototype.slice.call(panel.querySelectorAll(".shortcut-item, .search-result-item")).filter(function (item) {
      return !item.hidden && !item.closest("[hidden]");
    });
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

  function loadSearchIndex() {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (searchPromise) return searchPromise;
    searchError = false;
    searchPromise = fetch(ROOT + "assets/search-index.json")
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        var list = Array.isArray(data) ? data : (data && data.entries);
        if (!Array.isArray(list)) throw new Error("Bad search index");
        searchIndex = list.map(function (entry) {
          return {
            type: entry.type,
            title: entry.title || "",
            meta: entry.meta || "",
            url: entry.url || "/",
            haystack: normalize([entry.title, entry.meta, entry.text, entry.type].join(" "))
          };
        });
        return searchIndex;
      })
      .catch(function () {
        searchError = true;
        searchPromise = null;
        return null;
      });
    return searchPromise;
  }

  function clearSearchResults() {
    if (!searchResults) return;
    searchResults.innerHTML = "";
    searchResults.hidden = true;
  }

  function renderSearchResults(query) {
    clearSearchResults();
    if (!searchResults || !query || !searchIndex) return 0;
    var tokens = normalize(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return 0;

    var buckets = {};
    SEARCH_GROUPS.forEach(function (group) { buckets[group[0]] = []; });
    var total = 0;

    var fullQuery = tokens.join(" ");
    searchIndex.forEach(function (entry, index) {
      if (!buckets[entry.type]) return;
      var matches = tokens.every(function (token) {
        return entry.haystack.indexOf(token) !== -1;
      });
      if (!matches) return;

      // Specific entries whose titles match the query should come before a
      // general page that only mentions the words somewhere in its body.
      var title = normalize(entry.title);
      var titleWords = title.split(/\s+/);
      var meta = normalize(entry.meta);
      var score = 0;
      if (title === fullQuery) score += 100;
      if (title.indexOf(fullQuery) !== -1) score += 40;
      tokens.forEach(function (token) {
        if (titleWords.indexOf(token) !== -1) score += 14;
        else if (title.indexOf(token) !== -1) score += 8;
      });
      if (entry.type !== "page") score += 2;
      if (meta.indexOf(fullQuery) !== -1) score += 3;
      buckets[entry.type].push({ entry: entry, score: score, index: index });
      total += 1;
    });

    if (!total) return 0;

    var orderedGroups = SEARCH_GROUPS.map(function (group, groupIndex) {
      var list = buckets[group[0]];
      if (!list.length) return null;
      list.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
      return { key: group[0], label: group[1], list: list, order: groupIndex, top: list[0].score };
    }).filter(Boolean).sort(function (a, b) {
      return b.top - a.top || a.order - b.order;
    });

    var fragment = document.createDocumentFragment();
    orderedGroups.forEach(function (group) {
      var list = group.list;
      var section = document.createElement("div");
      section.className = "search-group";
      section.setAttribute("data-type", group.key);

      var heading = document.createElement("h3");
      heading.className = "search-group-title";
      heading.textContent = group.label + " (" + list.length + ")";
      section.appendChild(heading);

      var ul = document.createElement("ul");
      ul.className = "search-group-list";
      list.forEach(function (result) {
        var li = document.createElement("li");
        var link = document.createElement("a");
        link.className = "search-result-item";
        link.href = result.entry.url;

        var title = document.createElement("span");
        title.className = "search-result-title";
        title.textContent = result.entry.title;
        var meta = document.createElement("span");
        meta.className = "search-result-meta";
        meta.textContent = result.entry.meta || group[1];

        link.appendChild(title);
        link.appendChild(meta);
        li.appendChild(link);
        ul.appendChild(li);
      });
      section.appendChild(ul);
      fragment.appendChild(section);
    });

    searchResults.appendChild(fragment);
    searchResults.hidden = false;
    return total;
  }

  function updateSummary(query, quickShown, searchShown, loading) {
    var total = quickShown + searchShown;
    if (emptyMessage) {
      if (query && !loading && !searchError && total === 0) {
        emptyMessage.textContent = "No matches found.";
        emptyMessage.hidden = false;
      } else if (query && !loading && searchError && quickShown === 0) {
        emptyMessage.textContent = "Site search is unavailable.";
        emptyMessage.hidden = false;
      } else {
        emptyMessage.hidden = true;
      }
    }
    if (resultCount) {
      if (!query) resultCount.textContent = "";
      else if (loading) resultCount.textContent = "Searching\u2026";
      else if (searchError) resultCount.textContent = "Site search is unavailable." + (quickShown ? " Showing shortcuts only." : "");
      else if (!total) resultCount.textContent = "No matches found.";
      else resultCount.textContent = total === 1 ? "1 result." : total + " results.";
    }
  }

  function applyFilter() {
    if (liveSearch) liveSearch.sync();
    var query = filterInput ? filterInput.value.trim() : "";
    var needle = normalize(query);
    var quickShown = 0;

    allQuickItems().forEach(function (item) {
      var haystack = normalize(item.textContent + " " + (item.getAttribute("href") || "") + " " + (item.id || ""));
      var match = !needle || haystack.indexOf(needle) !== -1;
      item.hidden = !match;
      if (match) quickShown += 1;
    });

    if (!query) {
      clearSearchResults();
      updateSummary("", quickShown, 0, false);
      return;
    }

    var loading = !searchIndex && !searchError;
    clearSearchResults();
    updateSummary(query, quickShown, 0, loading);
    if (loading) {
      loadSearchIndex().then(function (index) {
        if (!filterInput || filterInput.value.trim() !== query) return;
        var shown = index ? renderSearchResults(query) : 0;
        updateSummary(query, visibleQuickCount(), shown, false);
      });
      return;
    }
    if (searchError) {
      updateSummary(query, quickShown, 0, false);
      return;
    }
    var searchShown = renderSearchResults(query);
    updateSummary(query, quickShown, searchShown, false);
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
    // Start fetching the small search index now, so results are ready by the
    // time the visitor types.
    loadSearchIndex();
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
      '<button type="button" class="footer-shortcuts-btn" data-shortcuts-open aria-haspopup="dialog">Search &amp; shortcuts <span aria-hidden="true">(?)</span></button>' +
      '<span class="footer-shortcuts-hint">Press <kbd>?</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> to search the site &middot; <kbd>Shift</kbd> + <kbd>D</kbd> changes the theme</span>';

    var middle = container.querySelector(".footer-middle") || container;
    var lastUpdated = middle.querySelector(".last-updated");
    if (lastUpdated) middle.insertBefore(row, lastUpdated);
    else middle.appendChild(row);
  }

  function build() {
    overlay = document.createElement("div");
    overlay.className = "shortcut-overlay";
    overlay.id = "shortcutPalette";
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="shortcut-panel" role="dialog" aria-modal="true" aria-labelledby="shortcutTitle">' +
        '<div class="shortcut-header">' +
          '<h2 class="shortcut-title" id="shortcutTitle">Search &amp; shortcuts</h2>' +
          '<button type="button" class="shortcut-close" aria-label="Close search and shortcuts">&times;</button>' +
        '</div>' +
        '<div class="shortcut-body">' +
          '<ul class="shortcut-list" id="shortcutList" aria-label="Quick shortcuts">' +
            '<li><a class="shortcut-item" href="' + ROOT + 'events-calendar">Events<span class="shortcut-hint" aria-hidden="true">Events Calendar</span></a></li>' +
            '<li><a class="shortcut-item" href="' + ROOT + 'tournaments">Tournaments<span class="shortcut-hint" aria-hidden="true">Upcoming &amp; past</span></a></li>' +
            '<li><a class="shortcut-item" href="' + (ROOT || "./") + '#rules-heading">Rules<span class="shortcut-hint" aria-hidden="true">Club rules</span></a></li>' +
            '<li><button type="button" class="shortcut-item" id="shortcutTheme">Change theme<span class="shortcut-hint" aria-hidden="true">Light / Dark / Auto &middot; Shift + D</span></button></li>' +
          '</ul>' +
          '<div class="search-results" id="searchResults" hidden></div>' +
          '<p class="shortcut-empty" hidden>No matches found.</p>' +
          '<p class="sr-only" id="shortcutResultCount" role="status" aria-live="polite" aria-atomic="true"></p>' +
        '</div>' +
        '<div class="shortcut-search">' +
          '<label class="sr-only" for="shortcutFilter">Search the site</label>' +
          '<input type="search" id="shortcutFilter" class="shortcut-filter" placeholder="Search pages, FAQ, events, news, books\u2026" autocomplete="off" spellcheck="false" aria-controls="shortcutList searchResults">' +
        '</div>' +
        '<p class="shortcut-foot">Search: <kbd>?</kbd> or <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>K</kbd> &middot; Move: arrows &middot; Open: <kbd>Enter</kbd> &middot; Close: <kbd>Esc</kbd></p>' +
      '</div>';
    document.body.appendChild(overlay);
    panel = overlay.querySelector(".shortcut-panel");
    filterInput = panel.querySelector(".shortcut-filter");
    emptyMessage = panel.querySelector(".shortcut-empty");
    resultCount = panel.querySelector(".shortcut-result-count, #shortcutResultCount");
    searchResults = panel.querySelector("#searchResults");
    if (filterInput) filterInput.addEventListener("input", applyFilter);
    if (filterInput && window.GCCLiveSearch) {
      liveSearch = window.GCCLiveSearch.attach(filterInput, { inline: true });
    }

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
      if (target.closest(".search-result-item") || target.closest("a.shortcut-item")) {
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
      event.preventDefault();
      if (search) {
        search.focus();
        if (typeof search.select === "function") search.select();
        return;
      }
      openPalette();
      return;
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
    document.addEventListener("click", function (event) {
      var trigger = event.target && event.target.closest ? event.target.closest("[data-shortcuts-open]") : null;
      if (!trigger || !overlay) return;
      event.preventDefault();
      openPalette();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
