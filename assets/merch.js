(function () {
  "use strict";

  // Merch photo viewer: the three real product photos are buttons that open
  // the same style of lightbox as the book covers. Placeholder cards (no
  // photo yet) are not changed. Escape, a click on the backdrop, or the close
  // button dismisses it and returns focus to the photo button.
  document.addEventListener("DOMContentLoaded", function () {
    var overlay = document.getElementById("merchLightboxOverlay");
    var img = document.getElementById("merchLightboxImage");
    var caption = document.getElementById("merchLightboxCaption");
    var closeBtn = document.getElementById("merchLightboxCloseBtn");
    if (!overlay || !img || !closeBtn) return;

    var returnFocusTo = null;

    function isOpen() {
      return overlay.classList.contains("open");
    }

    function open(src, alt, title, trigger) {
      returnFocusTo = trigger || null;
      img.src = src;
      img.alt = alt || title || "Merchandise photo";
      caption.textContent = title || alt || "";
      overlay.classList.add("open");
      overlay.setAttribute("aria-hidden", "false");
      closeBtn.focus();
    }

    function close() {
      if (!isOpen()) return;
      overlay.classList.remove("open");
      overlay.setAttribute("aria-hidden", "true");
      if (returnFocusTo && returnFocusTo.isConnected) returnFocusTo.focus();
      returnFocusTo = null;
    }

    var buttons = document.querySelectorAll(".merch-product .merch-photo-btn");
    Array.prototype.forEach.call(buttons, function (btn) {
      btn.addEventListener("click", function () {
        var image = btn.querySelector("img");
        var card = btn.closest(".merch-product");
        var nameEl = card ? card.querySelector(".merch-name") : null;
        var title = nameEl ? nameEl.textContent.trim() : "";
        if (!image) return;
        open(image.currentSrc || image.src, image.alt, title, btn);
      });
    });

    img.onerror = close;

    // A click anywhere on the overlay, including the close button, dismisses it.
    overlay.addEventListener("click", close);

    document.addEventListener("keydown", function (e) {
      if (!isOpen()) return;
      if (e.key === "Escape") {
        close();
        return;
      }
      // The close button is the only control, so keep focus on it.
      if (e.key === "Tab") {
        e.preventDefault();
        closeBtn.focus();
      }
    });
  });
})();
