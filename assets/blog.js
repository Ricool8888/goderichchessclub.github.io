(function () {
  "use strict";

  /*
   * The posts themselves are written into posts-and-news.html from
   * assets/posts.json by scripts/render-posts.mjs, so each one has a real
   * address (#post-id), is readable without JavaScript, and can be indexed.
   *
   * This script adds the extras on top: the search box, the year and category
   * filters, and the "Read more" buttons. It works on the cards already in the
   * page instead of building them, so nothing here is required to read a post.
   */

  var MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  var state = {
    posts: [],        // one entry per card in the page
    filterYear: null,
    filterMonth: null, // 0-indexed
    filterCategory: null,
    searchTerm: "",
    expandedId: null
  };

  // Search updates the address only after a short pause, so typing does not
  // fill the Back button with one history entry per letter.
  var searchUrlTimer = 0;

  var blogLayout = null;
  var blogSidebar = null;
  var blogToolbar = null;
  var filterButton = null;
  var filterCountBadge = null;
  var liveSearch = null;
  var filterSheet = null;
  var categoryBox = null;
  var archiveBox = null;
  var currentVisible = 0;
  var sheetMedia = window.matchMedia ? window.matchMedia("(max-width: 991px)") : null;

  function readPosts() {
    return Array.prototype.slice.call(document.querySelectorAll("#blogList .post-card")).map(function (card) {
      var date = new Date(card.getAttribute("data-date") + "T00:00:00");
      var titleEl = card.querySelector(".post-title");
      var dateEl = card.querySelector(".post-date");

      return {
        card: card,
        id: card.id,
        title: titleEl ? titleEl.textContent.replace(/\s+/g, " ").trim() : "",
        dateLabel: dateEl ? dateEl.textContent.replace(/\s+/g, " ").trim() : "",
        year: date.getFullYear(),
        month: date.getMonth(),
        category: card.getAttribute("data-category") || "",
        // Everything the visitor can read in the card, lower-cased once, so
        // search does not have to walk the DOM on every keystroke.
        haystack: (card.textContent || "").toLowerCase().replace(/\s+/g, " "),
        button: card.querySelector(".post-readmore")
      };
    });
  }

  function hasFilter() {
    return state.filterYear !== null || state.filterCategory !== null || state.searchTerm !== "";
  }

  function filterCount() {
    return (state.filterYear !== null || state.filterMonth !== null ? 1 : 0) +
      (state.filterCategory ? 1 : 0) +
      (state.searchTerm ? 1 : 0);
  }

  function sheetFilterCount() {
    return (state.filterYear !== null || state.filterMonth !== null ? 1 : 0) +
      (state.filterCategory ? 1 : 0);
  }

  function summaryCountText(visible) {
    var text = visible + (visible === 1 ? " post found" : " posts found");
    var active = filterCount();
    if (active) text += " \u00b7 " + active + (active === 1 ? " filter" : " filters");
    return text;
  }

  /* ---------------------------------------------------- filter summary */

  function buildSummary() {
    var list = document.getElementById("blogList");
    if (!list || document.getElementById("blogFilterSummary")) return;

    var summary = document.createElement("div");
    summary.className = "blog-filter-summary";
    summary.id = "blogFilterSummary";

    var count = document.createElement("p");
    count.className = "blog-result-count";
    count.id = "blogResultCount";
    count.setAttribute("aria-live", "polite");
    count.setAttribute("aria-atomic", "true");

    var chips = document.createElement("div");
    chips.className = "blog-active-filters";
    chips.id = "activeFilters";
    chips.setAttribute("aria-label", "Active filters");
    chips.hidden = true;

    summary.appendChild(count);
    summary.appendChild(chips);
    list.insertBefore(summary, list.firstChild);
  }

  function makeChip(label, ariaLabel, onRemove) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "filter-chip";
    chip.setAttribute("aria-label", ariaLabel);

    var text = document.createElement("span");
    text.className = "filter-chip-label";
    text.textContent = label;

    var remove = document.createElement("span");
    remove.className = "filter-chip-remove";
    remove.setAttribute("aria-hidden", "true");
    remove.textContent = "\u00d7";

    chip.appendChild(text);
    chip.appendChild(remove);
    chip.addEventListener("click", onRemove);
    return chip;
  }

  function clearFilter(kind) {
    var searchInput = document.getElementById("searchInput");

    if (kind === "date") {
      state.filterYear = null;
      state.filterMonth = null;
    } else if (kind === "category") {
      state.filterCategory = null;
    } else if (kind === "search") {
      state.searchTerm = "";
      if (searchInput) searchInput.value = "";
    }

    window.clearTimeout(searchUrlTimer);
    renderList("new");
    writeUrl("push");
    if (liveSearch) liveSearch.sync();

    var next = document.querySelector("#activeFilters .filter-chip") || searchInput;
    if (next) next.focus();
  }

  function syncSummary(visible) {
    var count = document.getElementById("blogResultCount");
    var chips = document.getElementById("activeFilters");
    if (!count || !chips) return;

    count.textContent = summaryCountText(visible);
    chips.innerHTML = "";

    if (state.filterYear !== null) {
      var dateLabel = state.filterMonth === null
        ? String(state.filterYear)
        : MONTH_NAMES[state.filterMonth] + " " + state.filterYear;
      chips.appendChild(makeChip(dateLabel, "Remove date filter: " + dateLabel, function () { clearFilter("date"); }));
    }

    if (state.filterCategory) {
      chips.appendChild(makeChip(state.filterCategory, "Remove category filter: " + state.filterCategory, function () { clearFilter("category"); }));
    }

    if (state.searchTerm) {
      chips.appendChild(makeChip("Search: " + state.searchTerm, "Remove search filter: " + state.searchTerm, function () { clearFilter("search"); }));
    }

    chips.hidden = !chips.children.length;

    var sheetCount = sheetFilterCount();
    if (filterCountBadge) {
      filterCountBadge.textContent = sheetCount ? String(sheetCount) : "";
      filterCountBadge.hidden = sheetCount === 0;
    }
    if (filterButton) {
      filterButton.setAttribute("aria-label", sheetCount
        ? "Filters, " + sheetCount + (sheetCount === 1 ? " active filter" : " active filters")
        : "Filters");
    }
    if (filterSheet) filterSheet.setStatus(count.textContent);
  }

  function resetAllFilters(focusSearch) {
    window.clearTimeout(searchUrlTimer);
    state.filterYear = null;
    state.filterMonth = null;
    state.filterCategory = null;
    state.searchTerm = "";
    var searchInput = document.getElementById("searchInput");
    if (searchInput) searchInput.value = "";
    renderList("all");
    if (liveSearch) liveSearch.sync();
    writeUrl("push");
    if (focusSearch && searchInput) searchInput.focus();
  }

  /* ------------------------------------------------------- sticky toolbar */

  function syncSheetLayout() {
    if (!filterSheet) return;
    var sheetMode = !!(sheetMedia && sheetMedia.matches);
    var body = filterSheet.getBody();
    if (sheetMode) {
      if (categoryBox && categoryBox.parentNode !== body) body.appendChild(categoryBox);
      if (archiveBox && archiveBox.parentNode !== body) body.appendChild(archiveBox);
      if (blogLayout) blogLayout.classList.add("sheet-layout");
    } else {
      if (categoryBox && categoryBox.parentNode !== blogSidebar) blogSidebar.appendChild(categoryBox);
      if (archiveBox && archiveBox.parentNode !== blogSidebar) blogSidebar.appendChild(archiveBox);
      if (blogLayout) blogLayout.classList.remove("sheet-layout");
    }
  }

  // Search stays in a compact sticky bar above the posts. On widths where the
  // sidebar drops below the list (under 992px), Categories and Archive move
  // into a draggable filter sheet opened by the Filters button.
  function buildStickyToolbar() {
    blogLayout = document.querySelector(".blog-layout");
    blogSidebar = document.querySelector(".blog-sidebar");
    if (!blogLayout || !blogSidebar || !blogLayout.parentNode) return;

    var searchInput = document.getElementById("searchInput");
    var searchBox = searchInput && searchInput.closest ? searchInput.closest(".sidebar-box") : null;
    var resetBtn = document.getElementById("resetFiltersBtn");

    blogToolbar = document.createElement("div");
    blogToolbar.className = "filter-sticky blog-sticky";
    if (searchBox) blogToolbar.appendChild(searchBox);

    filterButton = document.createElement("button");
    filterButton.type = "button";
    filterButton.className = "filter-open-btn blog-filter-btn";
    filterButton.innerHTML = 'Filters <span class="filter-count-badge" hidden></span>';
    filterCountBadge = filterButton.querySelector(".filter-count-badge");
    blogToolbar.appendChild(filterButton);

    if (resetBtn) {
      resetBtn.classList.add("filter-clear");
      resetBtn.textContent = "Clear";
      resetBtn.style.display = "none";
      blogToolbar.appendChild(resetBtn);
    }

    blogLayout.parentNode.insertBefore(blogToolbar, blogLayout);

    var categoryList = document.getElementById("categoryList");
    var archiveList = document.getElementById("archiveList");
    categoryBox = categoryList ? categoryList.closest(".sidebar-box") : null;
    archiveBox = archiveList ? archiveList.closest(".sidebar-box") : null;

    if (window.GCCFilterSheet) {
      filterSheet = window.GCCFilterSheet.create({
        id: "blogFilterSheet",
        title: "Filter posts",
        trigger: filterButton,
        clearLabel: "Clear filters",
        doneLabel: "Show posts",
        maxWidth: 991,
        onClear: function () { resetAllFilters(false); },
        onOpen: function () { if (filterSheet) filterSheet.setStatus(summaryCountText(currentVisible)); }
      });
      syncSheetLayout();
      if (sheetMedia) {
        var onChange = function () { syncSheetLayout(); };
        if (typeof sheetMedia.addEventListener === "function") sheetMedia.addEventListener("change", onChange);
        else if (typeof sheetMedia.addListener === "function") sheetMedia.addListener(onChange);
      }
    } else {
      filterButton.hidden = true;
    }
  }

  /* ------------------------------------------------------------ page address */

  // The chosen filters and search text live in the query string, e.g.
  // /posts-and-news?year=2026&month=11&category=Announcement&q=rapid
  // so a copied link opens the same list and Back/Forward restore it.
  function readUrlState() {
    var params = new URLSearchParams(window.location.search);

    var year = parseInt(params.get("year"), 10);
    if (!isFinite(year) || year < 2000 || year > 2100) year = null;

    var month = parseInt(params.get("month"), 10);
    if (year === null || !isFinite(month) || month < 1 || month > 12) month = null;

    var category = params.get("category") || null;
    if (category && !state.posts.some(function (post) { return post.category === category; })) {
      category = null;
    }

    return {
      filterYear: year,
      filterMonth: month === null ? null : month - 1,
      filterCategory: category,
      searchTerm: params.get("q") || ""
    };
  }

  function applyUrlState() {
    var next = readUrlState();
    state.filterYear = next.filterYear;
    state.filterMonth = next.filterMonth;
    state.filterCategory = next.filterCategory;
    state.searchTerm = next.searchTerm;
  }

  function stateUrl() {
    var params = new URLSearchParams(window.location.search);
    ["year", "month", "category", "q"].forEach(function (key) { params.delete(key); });

    if (state.filterYear !== null) {
      params.set("year", state.filterYear);
      if (state.filterMonth !== null) params.set("month", state.filterMonth + 1);
    }
    if (state.filterCategory) params.set("category", state.filterCategory);
    if (state.searchTerm) params.set("q", state.searchTerm);

    var query = params.toString();
    return window.location.pathname + (query ? "?" + query : "") + window.location.hash;
  }

  function writeUrl(mode) {
    var next = stateUrl();
    var current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;

    if (mode === "push" && window.history && window.history.pushState) {
      window.history.pushState({ blogFilters: true }, "", next);
    } else if (window.history && window.history.replaceState) {
      window.history.replaceState({ blogFilters: true }, "", next);
    }
  }

  function queueSearchUrl() {
    window.clearTimeout(searchUrlTimer);
    searchUrlTimer = window.setTimeout(function () { writeUrl("push"); }, 350);
  }

  /* ---------------------------------------------------------------- filters */

  function matches(post) {
    if (state.filterYear !== null && post.year !== state.filterYear) return false;
    if (state.filterMonth !== null && post.month !== state.filterMonth) return false;
    if (state.filterCategory && post.category !== state.filterCategory) return false;
    var needle = state.searchTerm.trim().toLowerCase();
    if (needle && post.haystack.indexOf(needle) === -1) return false;
    return true;
  }

  // Restart the short fade on a card. "new" fades only cards that were hidden
  // and are now shown, with a small stagger; "all" fades every visible card
  // together (used when the filters are cleared).
  function replayEnter(el, delayMs) {
    el.classList.remove("blog-enter");
    void el.offsetWidth;
    el.style.animationDelay = delayMs ? delayMs + "ms" : "";
    el.classList.add("blog-enter");
  }

  function renderList(motion) {
    var visible = 0;
    var entering = 0;
    var empty = document.getElementById("blogEmpty");
    var wasEmptyHidden = empty ? empty.hidden : true;

    state.posts.forEach(function (post) {
      var show = matches(post);
      var wasHidden = post.card.hidden;
      if (!show && post.readController && post.readController.isPlaying()) post.readController.stop();
      post.card.hidden = !show;

      if (show) {
        if (motion === "all") {
          replayEnter(post.card, 0);
        } else if (motion === "new" && wasHidden) {
          replayEnter(post.card, Math.min(entering, 6) * 35);
          entering += 1;
        }
        visible += 1;
      }
    });

    if (empty) {
      empty.hidden = visible > 0;
      if (motion && visible === 0 && wasEmptyHidden) replayEnter(empty, 0);
    }

    currentVisible = visible;
    syncArchive();
    syncCategories();
    syncSummary(visible);

    var resetBtn = document.getElementById("resetFiltersBtn");
    if (resetBtn) resetBtn.style.display = hasFilter() ? "inline-flex" : "none";
  }

  /* ---------------------------------------------------------------- archive */

  function buildArchive() {
    var container = document.getElementById("archiveList");
    if (!container) return;

    container.innerHTML = "";

    var byYear = {};
    state.posts.forEach(function (post) {
      byYear[post.year] = byYear[post.year] || {};
      byYear[post.year][post.month] = (byYear[post.year][post.month] || 0) + 1;
    });

    var years = Object.keys(byYear).map(Number).sort(function (a, b) { return b - a; });

    if (!years.length) {
      var none = document.createElement("p");
      none.className = "muted-note";
      none.textContent = "No posts yet.";
      container.appendChild(none);
      return;
    }

    years.forEach(function (year) {
      var wrap = document.createElement("div");
      wrap.className = "archive-year";

      var label = document.createElement("h3");
      label.className = "archive-year-label";
      label.textContent = year;
      wrap.appendChild(label);

      Object.keys(byYear[year]).map(Number).sort(function (a, b) { return b - a; }).forEach(function (month) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "archive-month-btn";
        btn.setAttribute("data-year", year);
        btn.setAttribute("data-month", month);

        var name = document.createElement("span");
        name.textContent = MONTH_NAMES[month];

        var count = document.createElement("span");
        count.className = "archive-count";
        count.textContent = byYear[year][month];

        btn.appendChild(name);
        btn.appendChild(count);

        btn.addEventListener("click", function () {
          if (state.filterYear === year && state.filterMonth === month) {
            state.filterYear = null;
            state.filterMonth = null;
          } else {
            state.filterYear = year;
            state.filterMonth = month;
          }
          renderList("new");
          writeUrl("push");
        });

        wrap.appendChild(btn);
      });

      container.appendChild(wrap);
    });
  }

  function syncArchive() {
    Array.prototype.slice.call(document.querySelectorAll(".archive-month-btn")).forEach(function (btn) {
      var active = Number(btn.getAttribute("data-year")) === state.filterYear &&
        Number(btn.getAttribute("data-month")) === state.filterMonth;
      btn.classList.toggle("active", active);
    });
  }

  /* ------------------------------------------------------------- categories */

  function buildCategories() {
    var container = document.getElementById("categoryList");
    if (!container) return;

    container.innerHTML = "";

    var seen = {};
    state.posts.forEach(function (post) { if (post.category) seen[post.category] = true; });

    Object.keys(seen).sort().forEach(function (category) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "category-pill";
      btn.setAttribute("data-category", category);
      btn.textContent = category;

      btn.addEventListener("click", function () {
        state.filterCategory = state.filterCategory === category ? null : category;
        renderList("new");
        writeUrl("push");
      });

      container.appendChild(btn);
    });
  }

  function syncCategories() {
    Array.prototype.slice.call(document.querySelectorAll(".category-pill")).forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-category") === state.filterCategory);
    });
  }

  /* ------------------------------------------------------- Read more / less */

  function postUrl(id) {
    var base = window.location.origin + window.location.pathname.replace(/\.html$/, "");
    return base + "#" + encodeURIComponent(id);
  }

  function postSpeechText(post) {
    var title = post.card.querySelector(".post-title");
    var full = post.card.querySelector(".post-full");
    var titleText = title ? title.textContent : "";
    var bodyText = full ? full.textContent : "";
    if (window.GCCReadAloud && window.GCCReadAloud.joinSentence) {
      return window.GCCReadAloud.joinSentence(titleText, bodyText);
    }
    return titleText;
  }

  // The same title and body, with a map back to their text nodes for the
  // sentence highlight. Falls back to getText when the helper is missing.
  function postSpeechMap(post) {
    if (!window.GCCReadAloud || typeof window.GCCReadAloud.mapDom !== "function" || typeof window.GCCReadAloud.joinMaps !== "function") return null;
    var title = post.card.querySelector(".post-title");
    var full = post.card.querySelector(".post-full");
    return window.GCCReadAloud.joinMaps(
      window.GCCReadAloud.mapDom(title ? [title] : []),
      window.GCCReadAloud.mapDom(full ? [full] : [])
    );
  }

  // Listen, Share and Print buttons sit beside the heading of an open post.
  // Listen reads the title and full text with the browser's own voice; Share
  // uses the same share menu, copy toast and checkmark as the social row, with
  // a link that points straight at that post; Print prints only that post.
  // The buttons stay hidden while the post is closed.
  function buildPostActions(post) {
    var title = post.card.querySelector(".post-title");
    if (!title) return;
    var link = title.querySelector("a");
    var shareTitle = link ? link.textContent.trim() : title.textContent.trim();

    var row = document.createElement("div");
    row.className = "post-heading-row";
    title.parentNode.insertBefore(row, title);
    row.appendChild(title);

    var actions = document.createElement("div");
    actions.className = "post-actions";
    actions.hidden = true;

    if (window.GCCReadAloud && window.GCCReadAloud.supported) {
      var readController = window.GCCReadAloud.create({
        className: "post-listen-btn",
        listenLabel: "Listen to the post: " + shareTitle,
        stopLabel: "Stop reading the post: " + shareTitle,
        getText: function () { return postSpeechText(post); },
        getTextMap: function () { return postSpeechMap(post); }
      });
      if (readController) {
        actions.appendChild(readController.controls);
        post.readController = readController;
      }
    }

    var wrap = document.createElement("span");
    wrap.className = "share-wrap post-share-wrap";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "post-share-btn";
    btn.setAttribute("aria-label", "Share this post");
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML =
      '<svg class="post-share-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>' +
        '<path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"/>' +
      '</svg>' +
      '<span class="post-share-label">Share</span>';
    wrap.appendChild(btn);
    actions.appendChild(wrap);
    row.appendChild(actions);

    if (window.GCCShare && typeof window.GCCShare.attach === "function") {
      post.shareController = window.GCCShare.attach(btn, function () {
        return { title: shareTitle, url: postUrl(post.id) };
      });
    }

    var printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "post-print-btn";
    printBtn.setAttribute("aria-label", "Print this post");
    printBtn.setAttribute("data-print-page", "");
    printBtn.innerHTML =
      '<svg class="post-print-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>' +
        '<rect x="6" y="14" width="12" height="8"/>' +
      '</svg>' +
      '<span class="post-print-label">Print</span>';
    // print.js owns the click, the print dialog and the page address. This
    // handler only marks which post the paper should show.
    printBtn.addEventListener("click", function () {
      Array.prototype.slice.call(document.querySelectorAll("#blogList .post-card")).forEach(function (card) {
        card.classList.toggle("is-print-target", card === post.card);
      });
      document.body.classList.add("print-open-post");
    });
    actions.appendChild(printBtn);

    post.actionsWrap = actions;
    post.shareButton = btn;
  }

  // The Print button marks only the open post for paper. Clear that mark after
  // the print dialog closes so a later browser print is not limited to it.
  function clearPrintTarget() {
    document.body.classList.remove("print-open-post");
    Array.prototype.slice.call(document.querySelectorAll("#blogList .post-card.is-print-target")).forEach(function (card) {
      card.classList.remove("is-print-target");
    });
  }

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function finishPostAnimation(post) {
    var full = post.card.querySelector(".post-full");
    if (post.fullAnimation) {
      var anim = post.fullAnimation;
      post.fullAnimation = null;
      try { anim.cancel(); } catch (e) {}
    }
    // Finished fill-mode animations stay attached to the element and would
    // hold the old height. Cancel every animation on this panel before it is
    // measured or opened again.
    if (full && typeof full.getAnimations === "function") {
      full.getAnimations().forEach(function (running) {
        try { running.cancel(); } catch (e) {}
      });
    }
    if (full) {
      full.style.height = "";
      full.style.overflow = "";
      full.style.opacity = "";
    }
  }

  // Read more / Show less uses a measured-height reveal, so the card opens to
  // its real height with a soft spring instead of jumping. Reduced-motion
  // visitors and browsers without the Web Animations API change at once.
  function revealPost(post, animate) {
    var full = post.card.querySelector(".post-full");
    finishPostAnimation(post);
    post.card.classList.add("expanded");
    post.card.classList.remove("collapsed");
    if (!animate || !full || typeof full.animate !== "function" || prefersReducedMotion()) return;

    var target = full.offsetHeight;
    if (!target) return;
    full.style.overflow = "hidden";
    full.style.height = "0px";
    full.style.opacity = "0";
    var anim = full.animate(
      [{ height: "0px", opacity: 0 }, { height: target + "px", opacity: 1 }],
      { duration: 360, easing: "cubic-bezier(0.22, 0.9, 0.3, 1.12)", fill: "both" }
    );
    post.fullAnimation = anim;
    anim.addEventListener("finish", function () {
      if (post.fullAnimation !== anim) return;
      post.fullAnimation = null;
      try { anim.cancel(); } catch (e) {}
      full.style.height = "";
      full.style.overflow = "";
      full.style.opacity = "";
    });
    anim.addEventListener("cancel", function () {
      if (post.fullAnimation === anim) post.fullAnimation = null;
    });
  }

  function hidePost(post, animate) {
    var full = post.card.querySelector(".post-full");
    var wasVisible = !!(full && full.getClientRects().length);
    var from = wasVisible ? full.getBoundingClientRect().height : 0;
    finishPostAnimation(post);
    if (animate && wasVisible && from && typeof full.animate === "function" && !prefersReducedMotion()) {
      full.style.overflow = "hidden";
      full.style.height = from + "px";
      var anim = full.animate(
        [{ height: from + "px", opacity: 1 }, { height: "0px", opacity: 0 }],
        { duration: 260, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "both" }
      );
      post.fullAnimation = anim;
      var finish = function () {
        if (post.fullAnimation !== anim) return;
        post.fullAnimation = null;
        try { anim.cancel(); } catch (e) {}
        full.style.height = "";
        full.style.overflow = "";
        full.style.opacity = "";
        post.card.classList.remove("expanded");
        post.card.classList.add("collapsed");
      };
      anim.addEventListener("finish", finish);
      anim.addEventListener("cancel", function () {
        if (post.fullAnimation === anim) post.fullAnimation = null;
      });
      return;
    }
    post.card.classList.remove("expanded");
    // Collapsed is the default once the script is running: without it the
    // full text stays visible, which is what a visitor without JavaScript
    // should get.
    post.card.classList.add("collapsed");
  }

  function setExpanded(id, animate) {
    var previousId = state.expandedId;
    state.expandedId = id;

    state.posts.forEach(function (post) {
      var open = post.id === id;
      if (open) revealPost(post, animate);
      else if (post.id === previousId) hidePost(post, animate);
      else hidePost(post, false);

      if (post.button) {
        post.button.setAttribute("aria-expanded", open ? "true" : "false");
        post.button.textContent = open ? "Show less \u2191" : "Read more \u2192";
      }

      if (post.actionsWrap) post.actionsWrap.hidden = !open;
      if (!open) {
        if (post.shareController) post.shareController.close();
        if (post.readController) post.readController.stop();
        if (post.shareButton) post.shareButton.setAttribute("aria-expanded", "false");
      }
    });
  }

  function init() {
    state.posts = readPosts();
    applyUrlState();

    state.posts.forEach(buildPostActions);

    state.posts.forEach(function (post) {
      if (!post.button) return;
      post.button.addEventListener("click", function () {
        setExpanded(state.expandedId === post.id ? null : post.id, true);
      });
    });

    // A link such as /posts-and-news#post-2026-11-09-winter-rapid opens that
    // post, whichever way the visitor arrived.
    function expandFromHash() {
      var id = window.location.hash.replace(/^#/, "");
      if (!id) return;
      if (state.posts.some(function (post) { return post.id === id; })) setExpanded(id);
    }

    window.addEventListener("hashchange", expandFromHash);
    window.addEventListener("afterprint", clearPrintTarget);

    // Remove the fade class after it finishes, so the next filter change can
    // play it again cleanly.
    document.addEventListener("animationend", function (e) {
      if (e.animationName !== "blog-enter") return;
      e.target.classList.remove("blog-enter");
      e.target.style.animationDelay = "";
    });

    buildSummary();
    buildArchive();
    buildCategories();
    buildStickyToolbar();

    var searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.value = state.searchTerm;
      searchInput.addEventListener("input", function (e) {
        state.searchTerm = e.target.value;
        renderList("new");
        queueSearchUrl();
      });

      // Open a post straight from the live search panel and bring it into view.
      var showPostFromSearch = function (post) {
        setExpanded(post.id, true);
        try {
          window.history.replaceState(null, "", "#" + post.id);
        } catch (e) {}
        window.requestAnimationFrame(function () {
          post.card.scrollIntoView({ block: "center" });
        });
      };

      if (window.GCCLiveSearch) {
        liveSearch = window.GCCLiveSearch.attach(searchInput, {
          emptyText: function (query) {
            return "No posts match \u201c" + query + "\u201d.";
          },
          results: function (query) {
            var needle = query.trim().toLowerCase();
            if (!needle) return [];
            return state.posts.filter(function (post) {
              if (state.filterYear !== null && post.year !== state.filterYear) return false;
              if (state.filterMonth !== null && post.month !== state.filterMonth) return false;
              if (state.filterCategory && post.category !== state.filterCategory) return false;
              return post.haystack.indexOf(needle) !== -1;
            }).map(function (post) {
              return {
                title: post.title,
                meta: [post.dateLabel, post.category].filter(Boolean).join(" \u00b7 "),
                onSelect: function () { showPostFromSearch(post); }
              };
            });
          }
        });
        liveSearch.sync();
      }
    }

    var resetBtn = document.getElementById("resetFiltersBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        resetAllFilters(true);
      });
    }

    // Back/Forward between filtered views restores the matching controls and
    // list without adding another history entry.
    window.addEventListener("popstate", function () {
      window.clearTimeout(searchUrlTimer);
      applyUrlState();
      if (searchInput) searchInput.value = state.searchTerm;
      if (liveSearch) liveSearch.sync();
      renderList("new");
      expandFromHash();
    });

    renderList();

    // Start with every post as an excerpt plus "Read more", like the list has
    // always looked. The full text is only in the HTML so a visitor without
    // JavaScript can still read it.
    setExpanded(null);
    expandFromHash();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
