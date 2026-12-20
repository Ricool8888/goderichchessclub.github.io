(function () {
  "use strict";

  // Cover images are named after the table title, e.g. "Checkmate.jpg".
  var IMAGES_DIR = "assets/books/images/";
  var HIDE_DELAY = 200; // ms - long enough to move the pointer from a row onto its preview
  var EDGE_GAP = 8;

  function coverSrc(title) {
    return IMAGES_DIR + encodeURIComponent(title) + ".jpg";
  }

  function rowTitle(row) {
    return row.cells[0].textContent.trim();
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

  // Sort control above the table. Sorting moves the existing rows, so the
  // table caption, column headers and title links keep working. The first
  // option leaves the authored order unchanged.
  function initSort(hidePreview) {
    var table = document.querySelector(".price-table");
    var wrap = table ? table.closest(".table-wrap") : null;
    var tbody = table ? table.tBodies[0] : null;
    if (!table || !wrap || !wrap.parentNode || !tbody) return;

    var toolbar = document.createElement("div");
    toolbar.className = "books-toolbar";

    var label = document.createElement("label");
    label.className = "books-sort-label";
    label.htmlFor = "booksSort";
    label.textContent = "Sort books";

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
    toolbar.appendChild(label);
    toolbar.appendChild(selectWrap);
    wrap.parentNode.insertBefore(toolbar, wrap);

    // Remember the authored order once, so "Original order" can restore it
    // after sorting by another column.
    var originalOrder = Array.prototype.slice.call(tbody.querySelectorAll("tr"));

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
          title: (row.cells[0] ? row.cells[0].textContent : "").trim(),
          author: (row.cells[1] ? row.cells[1].textContent : "").trim(),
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

    select.addEventListener("change", function () {
      if (hidePreview) hidePreview();
      sortRows(select.value);
    });
  }

  function init() {
    var rows = Array.prototype.slice.call(document.querySelectorAll(".price-table tbody tr"));
    var lightbox = initLightbox();
    if (!lightbox) return;

    var hidePreview = null;
    if (window.matchMedia("(hover: hover)").matches) {
      hidePreview = initHoverPreview(rows);
    }

    initSort(hidePreview);
    initTitleLinks(rows, lightbox, hidePreview);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
