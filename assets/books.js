(function () {
  "use strict";

  // Cover images are named after the table title, e.g. "Checkmate.jpg".
  var IMAGES_DIR = "assets/books/images/";
  var HIDE_DELAY = 200; // ms - long enough to move the pointer from a row onto its preview
  var EDGE_GAP = 8;
  var SORT_OPTIONS = [
    ["original", "Original order"],
    ["title", "Title (A\u2013Z)"],
    ["author", "Author (A\u2013Z)"],
    ["price-asc", "Price (low to high)"],
    ["price-desc", "Price (high to low)"]
  ];

  function coverSrc(title) {
    return IMAGES_DIR + encodeURIComponent(title) + ".jpg";
  }

  // Copy the node's visible text without the screen-reader-only new-tab notes
  // that assets/external-links.js adds inside links; titles must stay clean
  // for the cover image filename, captions, sorting and search.
  function cleanText(node) {
    var clone = node.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll(".sr-only"), function (note) {
      note.parentNode.removeChild(note);
    });
    return clone.textContent.trim();
  }

  function rowTitle(row) {
    return cleanText(row.cells[0]);
  }

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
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

  // The cover opens in a lightbox. Returns { open, close }.
  function initLightbox() {
    var overlay = document.getElementById("lightboxOverlay");
    var img = document.getElementById("lightboxImage");
    var caption = document.getElementById("lightboxCaption");
    var closeBtn = document.getElementById("lightboxCloseBtn");
    if (!overlay) return null;

    var returnFocusTo = null;

    function isOpen() {
      return overlay.classList.contains("open");
    }

    function open(title, trigger) {
      returnFocusTo = trigger || null;
      img.src = coverSrc(title);
      img.alt = "Cover of " + title;
      caption.textContent = title;
      overlay.classList.add("open");
      overlay.setAttribute("aria-hidden", "false");
      closeBtn.focus();
    }

    function close() {
      if (!isOpen()) return;
      overlay.classList.remove("open");
      overlay.setAttribute("aria-hidden", "true");
      if (returnFocusTo) returnFocusTo.focus();
      returnFocusTo = null;
    }

    img.onerror = close;

    // A click anywhere on the overlay, including the close button, dismisses it.
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape") close();
      // The close button is the only control, so keep focus on it.
      if (e.key === "Tab") { e.preventDefault(); closeBtn.focus(); }
    });

    return { open: open, close: close };
  }

  // Each title is an in-page link (#booksTable), so it never points at a cover
  // file. Every normal click, including modifier clicks, opens the cover in
  // the lightbox instead; a title right-click or copy-link cannot expose the
  // image file, with or without JavaScript.
  function initTitleLinks(rows, lightbox, beforeOpen) {
    rows.forEach(function (row) {
      var link = row.cells[0].querySelector(".book-title-link");
      if (!link) return;

      // These links open the cover lightbox in the page, not a new tab; keep
      // the shared external-link script from adding a new-tab cue.
      link.setAttribute("data-external-cue", "skip");
      Array.prototype.forEach.call(link.querySelectorAll(".external-link-icon, .sr-only"), function (cue) {
        cue.parentNode.removeChild(cue);
      });

      link.addEventListener("click", function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        if (beforeOpen) beforeOpen();
        lightbox.open(rowTitle(row), link);
      });
    });
  }

  // Mouse users: the cover appears beside the title while hovering a row. It
  // stays up while the pointer is over the row, and Escape dismisses it.
  // Images ignore the pointer (assets/image-protection.js), so the cover itself
  // does not keep the preview open. Returns a function that hides the preview.
  function initHoverPreview(rows) {
    var preview = document.createElement("img");
    preview.className = "book-preview";
    preview.alt = "";
    preview.setAttribute("aria-hidden", "true");
    document.body.appendChild(preview);

    var activeRow = null;
    var hideTimer = null;

    function position() {
      if (!activeRow) return;
      var cell = activeRow.cells[0].getBoundingClientRect();
      var row = activeRow.getBoundingClientRect();
      var x = cell.right - EDGE_GAP;
      var y = row.top + row.height / 2 - preview.offsetHeight / 2;
      x = Math.min(x, window.innerWidth - preview.offsetWidth - EDGE_GAP);
      y = Math.min(y, window.innerHeight - preview.offsetHeight - EDGE_GAP);
      preview.style.left = Math.max(EDGE_GAP, x) + "px";
      preview.style.top = Math.max(EDGE_GAP, y) + "px";
    }

    function show(row, src) {
      clearTimeout(hideTimer);
      if (activeRow === row) return;
      if (row.hidden) return;
      activeRow = row;
      preview.src = src;
      preview.classList.add("visible");
      position();
    }

    function hide() {
      clearTimeout(hideTimer);
      activeRow = null;
      preview.classList.remove("visible");
    }

    function hideSoon() {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, HIDE_DELAY);
    }

    preview.onload = position;
    preview.onerror = hide;

    rows.forEach(function (row) {
      var src = coverSrc(rowTitle(row));
      new Image().src = src; // preload so the cover appears instantly
      row.addEventListener("mouseenter", function () { show(row, src); });
      row.addEventListener("mouseleave", hideSoon);
    });

    // The preview is pinned to the viewport, so it would drift off its row.
    window.addEventListener("scroll", hide, { passive: true });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") hide();
    });

    return hide;
  }

  // Toolbar above the table: search, sort, print, a live count and active
  // filter chips. The toolbar sticks below the header, and on phone widths the
  // sort choices move into a draggable bottom sheet. Search text and sort
  // choice live in the page address (?q=endgame&sort=title) so a copied link
  // opens the same list and Back/Forward restore the controls. Sorting moves
  // the existing rows, so the table caption, column headers, title links and
  // (while searching) hidden rows all keep working.
  function initToolbar(hidePreview) {
    var table = document.querySelector(".price-table");
    var wrap = table ? table.closest(".table-wrap") : null;
    var tbody = table ? table.tBodies[0] : null;
    if (!table || !wrap || !wrap.parentNode || !tbody) return;

    if (!table.id) table.id = "booksTable";

    var toolbar = document.createElement("div");
    toolbar.className = "books-toolbar filter-sticky";

    // Search group
    var searchWrap = document.createElement("div");
    searchWrap.className = "books-search-wrap";
    var searchLabel = document.createElement("label");
    searchLabel.className = "sr-only";
    searchLabel.htmlFor = "booksSearchInput";
    searchLabel.textContent = "Search books";
    var searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.id = "booksSearchInput";
    searchInput.className = "books-search-input";
    searchInput.placeholder = "Search books";
    searchInput.autocomplete = "off";
    searchInput.setAttribute("aria-controls", table.id);
    searchWrap.appendChild(searchLabel);
    searchWrap.appendChild(searchInput);

    // Sort group (desktop and wider screens)
    var sortLabel = document.createElement("label");
    sortLabel.className = "books-sort-label";
    sortLabel.htmlFor = "booksSort";
    sortLabel.textContent = "Sort books";
    var selectWrap = document.createElement("span");
    selectWrap.className = "books-sort-wrap";
    var select = document.createElement("select");
    select.id = "booksSort";
    select.className = "books-sort-select";
    SORT_OPTIONS.forEach(function (option) {
      var opt = document.createElement("option");
      opt.value = option[0];
      opt.textContent = option[1];
      select.appendChild(opt);
    });
    selectWrap.appendChild(select);
    var sortGroup = document.createElement("div");
    sortGroup.className = "books-sort-group";
    sortGroup.appendChild(sortLabel);
    sortGroup.appendChild(selectWrap);

    // Sort button for phones; it opens the sort sheet.
    var sortTrigger = document.createElement("button");
    sortTrigger.type = "button";
    sortTrigger.className = "books-sort-trigger";
    sortTrigger.innerHTML = 'Sort books <span class="filter-count-badge" hidden></span>';

    // Print button (assets/print.js opens the browser print dialog).
    var printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "btn-secondary print-btn books-print-btn";
    printBtn.setAttribute("data-print-page", "");
    printBtn.textContent = "Print";

    var summary = document.createElement("div");
    summary.className = "books-filter-summary";

    var count = document.createElement("p");
    count.id = "booksResultCount";
    count.className = "books-result-count";
    count.setAttribute("role", "status");
    count.setAttribute("aria-live", "polite");
    count.setAttribute("aria-atomic", "true");

    var chips = document.createElement("div");
    chips.className = "books-active-filters blog-active-filters";
    chips.id = "booksActiveFilters";
    chips.setAttribute("aria-label", "Active filters");
    chips.hidden = true;

    var clearAllBtn = document.createElement("button");
    clearAllBtn.type = "button";
    clearAllBtn.className = "filter-clear books-clear-all";
    clearAllBtn.textContent = "Clear";
    clearAllBtn.hidden = true;

    summary.appendChild(count);
    summary.appendChild(chips);
    summary.appendChild(clearAllBtn);

    var empty = document.createElement("p");
    empty.className = "books-empty muted-note";
    empty.textContent = "No books match your search.";
    empty.hidden = true;

    toolbar.appendChild(searchWrap);
    toolbar.appendChild(sortGroup);
    toolbar.appendChild(sortTrigger);
    toolbar.appendChild(printBtn);
    toolbar.appendChild(summary);
    toolbar.appendChild(empty);
    wrap.parentNode.insertBefore(toolbar, wrap);

    // Sort sheet on phone widths.
    var sortSheet = null;
    var sortOptionButtons = [];
    if (window.GCCFilterSheet) {
      sortSheet = window.GCCFilterSheet.create({
        id: "booksFilterSheet",
        title: "Sort books",
        trigger: sortTrigger,
        clearLabel: "Clear filters",
        doneLabel: "Show books",
        maxWidth: 640,
        onClear: function () {
          clearAll("push");
        },
        onOpen: function () {
          markActiveSortOption(true);
          updateSheetStatus();
        }
      });
      var optionsWrap = document.createElement("div");
      optionsWrap.className = "books-sort-options";
      optionsWrap.setAttribute("role", "group");
      optionsWrap.setAttribute("aria-label", "Sort books");
      SORT_OPTIONS.forEach(function (option) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "books-sort-option";
        btn.setAttribute("aria-pressed", "false");
        btn.setAttribute("data-sort", option[0]);
        btn.textContent = option[1];
        btn.addEventListener("click", function () {
          setSort(option[0], "push");
          if (sortSheet) sortSheet.close();
        });
        optionsWrap.appendChild(btn);
        sortOptionButtons.push(btn);
      });
      sortSheet.getBody().appendChild(optionsWrap);
    }

    // Remember the authored order once, so "Original order" can restore it
    // after sorting by another column.
    var originalOrder = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
    var haystacks = originalOrder.map(function (row) { return normalize(cleanText(row)); });
    var currentSort = "original";
    var searchUrlTimer = 0;
    var liveSearch = null;
    var rowHitTimer = 0;

    function isSortValue(value) {
      return SORT_OPTIONS.some(function (option) { return option[0] === value; });
    }

    function sortLabelFor(value) {
      var hit = SORT_OPTIONS.filter(function (option) { return option[0] === value; })[0];
      return hit ? hit[1] : SORT_OPTIONS[0][1];
    }

    function priceFor(row) {
      var cell = row.querySelector(".price-col");
      if (!cell) return 0;
      var value = parseFloat(cell.textContent.replace(/[^0-9.]/g, ""));
      return isFinite(value) ? value : 0;
    }

    function sortRows(mode) {
      var entries = Array.prototype.slice.call(tbody.querySelectorAll("tr")).map(function (row, index) {
        var original = originalOrder.indexOf(row);
        return {
          row: row,
          index: original === -1 ? index : original,
          title: (row.cells[0] ? cleanText(row.cells[0]) : "").trim(),
          author: (row.cells[1] ? cleanText(row.cells[1]) : "").trim(),
          price: priceFor(row)
        };
      });

      entries.sort(function (a, b) {
        if (mode === "title" || mode === "author") {
          return a[mode].localeCompare(b[mode], undefined, { numeric: true, sensitivity: "base" }) || a.index - b.index;
        }
        if (mode === "price-asc") return a.price - b.price || a.index - b.index;
        if (mode === "price-desc") return b.price - a.price || a.index - b.index;
        return a.index - b.index;
      });

      entries.forEach(function (entry) { tbody.appendChild(entry.row); });
    }

    function readUrlState() {
      var params = new URLSearchParams(window.location.search);
      var sort = params.get("sort");
      if (!sort || !isSortValue(sort)) sort = "original";
      return { q: params.get("q") || "", sort: sort };
    }

    function stateUrl() {
      var params = new URLSearchParams(window.location.search);
      var query = searchInput.value.trim();
      if (query) params.set("q", query);
      else params.delete("q");
      if (currentSort !== "original") params.set("sort", currentSort);
      else params.delete("sort");
      var search = params.toString();
      return window.location.pathname + (search ? "?" + search : "") + window.location.hash;
    }

    function writeUrl(mode) {
      var next = stateUrl();
      var current = window.location.pathname + window.location.search + window.location.hash;
      if (next === current) return;
      if (mode === "push" && window.history && window.history.pushState) {
        window.history.pushState({ booksFilters: true }, "", next);
      } else if (window.history && window.history.replaceState) {
        window.history.replaceState({ booksFilters: true }, "", next);
      }
    }

    function queueSearchUrl() {
      window.clearTimeout(searchUrlTimer);
      searchUrlTimer = window.setTimeout(function () { writeUrl("push"); }, 350);
    }

    function markActiveSortOption(withAutofocus) {
      sortOptionButtons.forEach(function (btn) {
        var active = btn.getAttribute("data-sort") === currentSort;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        if (withAutofocus) {
          if (active) btn.setAttribute("data-filter-autofocus", "");
          else btn.removeAttribute("data-filter-autofocus");
        }
      });
    }

    function summaryText(shown) {
      var query = normalize(searchInput.value);
      var text;
      if (!query) {
        text = originalOrder.length + (originalOrder.length === 1 ? " book" : " books");
      } else {
        text = shown + " of " + originalOrder.length + (originalOrder.length === 1 ? " book" : " books");
      }
      var active = (query ? 1 : 0) + (currentSort !== "original" ? 1 : 0);
      if (active) text += " \u00b7 " + active + (active === 1 ? " filter" : " filters");
      return text;
    }

    function updateSheetStatus() {
      if (!sortSheet) return;
      sortSheet.setStatus(summaryText(lastShown));
    }

    var lastShown = originalOrder.length;

    function refreshSummary(shown) {
      var query = normalize(searchInput.value);
      var active = (query ? 1 : 0) + (currentSort !== "original" ? 1 : 0);
      count.textContent = summaryText(shown);

      chips.innerHTML = "";
      if (query) {
        chips.appendChild(makeChip(
          "Search: " + searchInput.value.trim(),
          "Remove search filter: " + searchInput.value.trim(),
          function () {
            window.clearTimeout(searchUrlTimer);
            searchInput.value = "";
            applyFilter();
            if (liveSearch) liveSearch.sync();
            writeUrl("push");
            searchInput.focus();
          }
        ));
      }
      if (currentSort !== "original") {
        chips.appendChild(makeChip(
          "Sort: " + sortLabelFor(currentSort),
          "Remove sort filter: " + sortLabelFor(currentSort),
          function () {
            setSort("original", "push");
            var next = sortTrigger.getClientRects().length ? sortTrigger : select;
            if (next) next.focus();
          }
        ));
      }
      chips.hidden = !chips.children.length;
      clearAllBtn.hidden = active === 0;

      var badge = sortTrigger.querySelector(".filter-count-badge");
      if (badge) {
        badge.textContent = currentSort !== "original" ? "1" : "";
        badge.hidden = currentSort === "original";
      }
      sortTrigger.setAttribute("aria-label", currentSort === "original"
        ? "Sort books"
        : "Sort books, currently " + sortLabelFor(currentSort));
      markActiveSortOption(false);
      updateSheetStatus();
    }

    function applyFilter() {
      var query = normalize(searchInput.value);
      var tokens = query ? query.split(" ").filter(Boolean) : [];
      var shown = 0;

      originalOrder.forEach(function (row, index) {
        var show = !tokens.length || tokens.every(function (token) {
          return haystacks[index].indexOf(token) !== -1;
        });
        row.hidden = !show;
        if (show) shown += 1;
      });

      lastShown = shown;
      if (hidePreview) hidePreview();
      empty.hidden = !(tokens.length && shown === 0);
      refreshSummary(shown);
    }

    function setSort(mode, writeMode) {
      if (!isSortValue(mode)) mode = "original";
      currentSort = mode;
      select.value = mode;
      sortRows(mode);
      applyFilter();
      if (writeMode) writeUrl(writeMode);
    }

    function clearAll(mode) {
      window.clearTimeout(searchUrlTimer);
      searchInput.value = "";
      currentSort = "original";
      select.value = "original";
      sortRows("original");
      applyFilter();
      if (liveSearch) liveSearch.sync();
      writeUrl(mode || "push");
    }

    // Bring a book row into view and flash it after picking a live result.
    function showRow(row) {
      if (!row || row.hidden) return;
      if (hidePreview) hidePreview();
      row.scrollIntoView({ block: "center" });
      row.classList.remove("is-search-hit");
      void row.offsetWidth;
      row.classList.add("is-search-hit");
      window.clearTimeout(rowHitTimer);
      rowHitTimer = window.setTimeout(function () {
        row.classList.remove("is-search-hit");
      }, 1500);
    }

    searchInput.addEventListener("input", function () {
      applyFilter();
      queueSearchUrl();
    });
    if (window.GCCLiveSearch) {
      liveSearch = window.GCCLiveSearch.attach(searchInput, {
        emptyText: function (query) {
          return "No books match \u201c" + query + "\u201d.";
        },
        results: function (query) {
          var q = normalize(query);
          var tokens = q ? q.split(" ").filter(Boolean) : [];
          if (!tokens.length) return [];
          var found = [];
          originalOrder.forEach(function (row, index) {
            var show = tokens.every(function (token) {
              return haystacks[index].indexOf(token) !== -1;
            });
            if (!show) return;
            var author = row.cells[1] ? cleanText(row.cells[1]).trim() : "";
            var priceCell = row.querySelector(".price-col");
            var price = priceCell ? cleanText(priceCell).trim() : "";
            found.push({
              title: rowTitle(row),
              meta: [author, price].filter(Boolean).join(" \u00b7 "),
              onSelect: function () { showRow(row); }
            });
          });
          return found;
        }
      });
    }
    clearAllBtn.addEventListener("click", function () {
      clearAll("push");
      searchInput.focus();
    });
    select.addEventListener("change", function () {
      if (hidePreview) hidePreview();
      setSort(select.value, "push");
    });

    window.addEventListener("popstate", function () {
      window.clearTimeout(searchUrlTimer);
      var next = readUrlState();
      searchInput.value = next.q;
      currentSort = next.sort;
      select.value = next.sort;
      sortRows(next.sort);
      applyFilter();
      if (liveSearch) liveSearch.sync();
    });

    // Restore the search text and sort choice from the page address.
    var initial = readUrlState();
    searchInput.value = initial.q;
    currentSort = initial.sort;
    select.value = initial.sort;
    if (currentSort !== "original") sortRows(currentSort);
    applyFilter();
    if (liveSearch) liveSearch.sync();
  }

  function init() {
    var rows = Array.prototype.slice.call(document.querySelectorAll(".price-table tbody tr"));
    var lightbox = initLightbox();
    if (!lightbox) return;

    var hidePreview = null;
    if (window.matchMedia("(hover: hover)").matches) {
      hidePreview = initHoverPreview(rows);
    }

    initToolbar(hidePreview);
    initTitleLinks(rows, lightbox, hidePreview);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
