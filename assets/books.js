(function () {
  "use strict";

  // Cover images are named after the table title, e.g. "Checkmate.jpg".
  var IMAGES_DIR = "assets/books/images/";
  var HIDE_DELAY = 200; // ms - long enough to move the pointer from a row onto its preview
  var EDGE_GAP = 8;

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

  // Each title is a link to its cover image in the page markup, so the cover
  // opens from a keyboard or a touch screen without this script. Where the
  // script runs, the click is caught and the cover opens in the lightbox
  // instead; a link opened with a modifier key still goes to the image, which
  // is what a visitor asking for a new tab expects.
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
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (beforeOpen) beforeOpen();
        lightbox.open(rowTitle(row), link);
      });
    });
  }

  // Mouse users: the cover appears beside the title while hovering a row. It
  // stays up while the pointer is over the row or the cover itself, and
  // Escape dismisses it. Returns a function that hides the preview.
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
    preview.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
    preview.addEventListener("mouseleave", hideSoon);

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

  // Toolbar above the table: search, sort, print and a live count. Sorting
  // moves the existing rows, so the table caption, column headers, title
  // links and (while searching) hidden rows all keep working. The first sort
  // option leaves the authored order unchanged.
  function initToolbar(hidePreview) {
    var table = document.querySelector(".price-table");
    var wrap = table ? table.closest(".table-wrap") : null;
    var tbody = table ? table.tBodies[0] : null;
    if (!table || !wrap || !wrap.parentNode || !tbody) return;

    if (!table.id) table.id = "booksTable";

    var toolbar = document.createElement("div");
    toolbar.className = "books-toolbar";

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
    var clearBtn = document.createElement("button");
    clearBtn.type = "button";
    clearBtn.className = "books-search-clear";
    clearBtn.textContent = "Clear";
    clearBtn.hidden = true;
    searchWrap.appendChild(searchLabel);
    searchWrap.appendChild(searchInput);
    searchWrap.appendChild(clearBtn);

    // Sort group
    var sortLabel = document.createElement("label");
    sortLabel.className = "books-sort-label";
    sortLabel.htmlFor = "booksSort";
    sortLabel.textContent = "Sort books";
    var selectWrap = document.createElement("span");
    selectWrap.className = "books-sort-wrap";
    var select = document.createElement("select");
    select.id = "booksSort";
    select.className = "books-sort-select";
    [
      ["original", "Original order"],
      ["title", "Title (A\u2013Z)"],
      ["author", "Author (A\u2013Z)"],
      ["price-asc", "Price (low to high)"],
      ["price-desc", "Price (high to low)"]
    ].forEach(function (option) {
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

    // Print button (assets/print.js opens the browser print dialog).
    var printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "btn-secondary print-btn books-print-btn";
    printBtn.setAttribute("data-print-page", "");
    printBtn.textContent = "Print";

    var count = document.createElement("p");
    count.id = "booksResultCount";
    count.className = "books-result-count";
    count.setAttribute("role", "status");
    count.setAttribute("aria-live", "polite");
    count.setAttribute("aria-atomic", "true");

    var empty = document.createElement("p");
    empty.className = "books-empty muted-note";
    empty.textContent = "No books match your search.";
    empty.hidden = true;

    toolbar.appendChild(searchWrap);
    toolbar.appendChild(sortGroup);
    toolbar.appendChild(printBtn);
    toolbar.appendChild(count);
    toolbar.appendChild(empty);
    wrap.parentNode.insertBefore(toolbar, wrap);

    // Remember the authored order once, so "Original order" can restore it
    // after sorting by another column.
    var originalOrder = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
    var haystacks = originalOrder.map(function (row) { return normalize(cleanText(row)); });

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

      if (hidePreview) hidePreview();
      clearBtn.hidden = !query;
      empty.hidden = !(query && shown === 0);
      if (!query) {
        count.textContent = originalOrder.length + (originalOrder.length === 1 ? " book" : " books");
      } else {
        count.textContent = shown + " of " + originalOrder.length + (originalOrder.length === 1 ? " book" : " books");
      }
    }

    searchInput.addEventListener("input", applyFilter);
    clearBtn.addEventListener("click", function () {
      searchInput.value = "";
      applyFilter();
      searchInput.focus();
    });

    select.addEventListener("change", function () {
      if (hidePreview) hidePreview();
      sortRows(select.value);
    });

    applyFilter();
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
