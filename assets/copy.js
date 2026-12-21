(function () {
  "use strict";

  // Copy buttons next to the club email (in the shared footer and page
  // bodies) and the two meeting addresses. Clicking one copies the value in
  // its data-copy attribute, briefly turns its icon into a checkmark, and
  // shows a short toast in the bottom corner. The toast is a live region, so
  // screen readers announce it as well.

  var toast = null;
  var hideTimer = 0;
  var showTimer = 0;

  function getToast() {
    if (toast) return toast;
    toast = document.createElement("div");
    toast.className = "copy-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.setAttribute("aria-atomic", "true");
    document.body.appendChild(toast);
    return toast;
  }

  function showToast(message) {
    var el = getToast();
    window.clearTimeout(hideTimer);
    window.clearTimeout(showTimer);
    el.classList.remove("is-visible");
    el.textContent = "";
    // Fill the live region on the next tick, so copying the same text twice
    // in a row is announced again.
    showTimer = window.setTimeout(function () {
      el.textContent = message;
      el.classList.add("is-visible");
      hideTimer = window.setTimeout(function () {
        el.classList.remove("is-visible");
      }, 2600);
    }, 20);
  }

  function legacyCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        return navigator.clipboard.writeText(text).catch(function () {
          if (!legacyCopy(text)) throw new Error("copy failed");
        });
      } catch (e) { /* fall through to the old method */ }
    }
    if (legacyCopy(text)) return Promise.resolve();
    return Promise.reject(new Error("copy failed"));
  }

  function markCopied(button) {
    window.clearTimeout(button._copiedTimer);
    button.classList.remove("is-copied");
    // Restart the pop animation when the button is clicked again quickly.
    void button.offsetWidth;
    button.classList.add("is-copied");
    button._copiedTimer = window.setTimeout(function () {
      button.classList.remove("is-copied");
    }, 1600);
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest ? event.target.closest("[data-copy]") : null;
    if (!button) return;
    var text = button.getAttribute("data-copy");
    if (!text) return;
    copy(text).then(function () {
      markCopied(button);
      showToast("Copied to clipboard!");
    }, function () {
      showToast("Could not copy. Select the text and copy it.");
    });
  });
})();
