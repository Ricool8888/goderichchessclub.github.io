(function () {
  "use strict";

  // Every link that opens in a new tab gets a small visible arrow and a
  // hidden "(opens in a new tab)" note for screen readers. The script runs
  // from the shared footer, so all pages get the same cue. Links with an
  // existing aria-label (such as the icon-only social buttons) get the note
  // added to that label instead of a visible arrow. Download links are left
  // alone, and button-like links get the hidden note without the arrow.
  var SELECTOR = 'a[target="_blank"][href]';
  var ICON_SKIP = ".social-btn, .btn-primary, .btn-secondary, .btn-join, .btn-calendar, .tab-toolbar-btn, .skip-link";

  function addExternalCues() {
    var links = document.querySelectorAll(SELECTOR);
    Array.prototype.forEach.call(links, function (link) {
      if (link.hasAttribute("data-external-cue")) return;
      link.setAttribute("data-external-cue", "true");

      if (link.hasAttribute("download")) {
        link.setAttribute("data-external-cue", "skip");
        return;
      }

      // Book title links open the cover lightbox in the page (assets/books.js),
      // so a new-tab cue would be wrong while scripts are running.
      if (link.classList.contains("book-title-link")) {
        link.setAttribute("data-external-cue", "skip");
        return;
      }

      var existingLabel = link.getAttribute("aria-label");
      if (existingLabel) {
        if (existingLabel.indexOf("opens in a new tab") === -1) {
          link.setAttribute("aria-label", existingLabel.replace(/[\s.]+$/, "") + ", opens in a new tab");
        }
        return;
      }

      var skipIcon = link.matches && link.matches(ICON_SKIP);
      if (!skipIcon) {
        var icon = document.createElement("span");
        icon.className = "external-link-icon";
        icon.setAttribute("aria-hidden", "true");
        link.appendChild(icon);
      }

      var note = document.createElement("span");
      note.className = "sr-only";
      note.textContent = " (opens in a new tab)";
      link.appendChild(note);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      // Let the page scripts read their original text first; the cues are
      // added on the next tick and again after the load event.
      window.setTimeout(addExternalCues, 0);
    });
  } else {
    window.setTimeout(addExternalCues, 0);
  }
  // Catch links rendered just after DOMContentLoaded (for example by page
  // scripts that fetch data).
  window.addEventListener("load", addExternalCues);
})();
