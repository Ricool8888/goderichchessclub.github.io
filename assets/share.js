(function () {
  "use strict";

  // Share buttons: the one in the social row and the Share button on an open
  // blog post. Uses the device share sheet where the browser has one (phones,
  // most desktops); otherwise opens a small menu with Facebook, X, Email and
  // copy-link options. On phone widths the fallback menu becomes a bottom
  // sheet with a grab handle that can be dragged down to close; desktop keeps
  // the small popover. Copying shows the same toast as the copy buttons, and
  // the button shows a brief checkmark after a successful share or copy.

  var toast = null;
  var toastShowTimer = 0;
  var toastHideTimer = 0;
  var sheetBackdrop = null;
  var activeSheetClose = null;
  var sheetMedia = window.matchMedia ? window.matchMedia("(max-width: 640px)") : null;

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function shareData() {
    return { title: document.title, url: window.location.href };
  }

  function emailHref(data) {
    return "mailto:?subject=" + encodeURIComponent(data.title) +
      "&body=" + encodeURIComponent(data.title + "\n" + data.url);
  }

  function showToast(message) {
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "copy-toast share-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.setAttribute("aria-atomic", "true");
      document.body.appendChild(toast);
    }
    window.clearTimeout(toastShowTimer);
    window.clearTimeout(toastHideTimer);
    toast.classList.remove("is-visible");
    toast.textContent = "";
    toastShowTimer = window.setTimeout(function () {
      toast.textContent = message;
      toast.classList.add("is-visible");
      toastHideTimer = window.setTimeout(function () {
        toast.classList.remove("is-visible");
      }, 2600);
    }, 20);
  }

  function markShared(button) {
    if (!button) return;
    window.clearTimeout(button._sharedTimer);
    button.classList.remove("is-copied");
    void button.offsetWidth;
    button.classList.add("is-copied");
    button._sharedTimer = window.setTimeout(function () {
      button.classList.remove("is-copied");
    }, 1600);
  }

  function fallbackCopy(url) {
    var input = document.createElement("textarea");
    input.value = url;
    input.setAttribute("readonly", "");
    input.style.position = "absolute";
    input.style.left = "-9999px";
    document.body.appendChild(input);
    input.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(input);
    return ok;
  }

  function copyLink(url, done, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () {
        if (fallbackCopy(url)) done();
        else if (fail) fail();
      });
    } else if (fallbackCopy(url)) {
      done();
    } else if (fail) {
      fail();
    }
  }

  function isSheetMode() {
    return !!(sheetMedia ? sheetMedia.matches : window.innerWidth <= 640);
  }

  function ensureBackdrop() {
    if (sheetBackdrop) return;
    sheetBackdrop = document.createElement("div");
    sheetBackdrop.className = "share-sheet-backdrop";
    sheetBackdrop.setAttribute("hidden", "");
    document.body.appendChild(sheetBackdrop);
    sheetBackdrop.addEventListener("click", function () {
      if (activeSheetClose) activeSheetClose();
    });
  }

  function showSheetBackdrop(owner, closeFn) {
    ensureBackdrop();
    sheetBackdrop._owner = owner;
    activeSheetClose = closeFn;
    sheetBackdrop.removeAttribute("hidden");
    document.body.classList.add("share-sheet-open");
    inertBackground(owner);
  }

  function hideSheetBackdrop(owner) {
    if (!sheetBackdrop) return false;
    if (owner && sheetBackdrop._owner && sheetBackdrop._owner !== owner) return false;
    sheetBackdrop._owner = null;
    activeSheetClose = null;
    sheetBackdrop.setAttribute("hidden", "");
    document.body.classList.remove("share-sheet-open");
    return true;
  }

  // The phone sheet is modal, so the rest of the page is made inert while it
  // is open. Each sibling is restored to whatever state it had before.
  function inertBackground(ownerMenu) {
    Array.prototype.forEach.call(document.body.children, function (child) {
      if (child === ownerMenu || child === sheetBackdrop || child === toast || child.tagName === "SCRIPT") return;
      if (child._shareInertedByShare) return;
      child._shareWasInert = !!child.inert;
      child._shareInertedByShare = true;
      if (!child.inert) child.inert = true;
    });
  }

  function restoreBackground() {
    Array.prototype.forEach.call(document.body.children, function (child) {
      if (!child._shareInertedByShare) return;
      child.inert = child._shareWasInert;
      delete child._shareInertedByShare;
      delete child._shareWasInert;
    });
  }

  function buildMenu(data) {
    var url = encodeURIComponent(data.url);
    var text = encodeURIComponent(data.title);
    var menu = document.createElement("div");
    menu.className = "share-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Share options");
    menu.hidden = true;
    menu.innerHTML =
      '<div class="share-sheet-handle" aria-hidden="true"></div>' +
      '<a role="menuitem" href="https://www.facebook.com/sharer/sharer.php?u=' + url + '" target="_blank" rel="noopener noreferrer">Facebook</a>' +
      '<a role="menuitem" href="https://x.com/intent/post?url=' + url + '&text=' + text + '" target="_blank" rel="noopener noreferrer">X</a>' +
      '<a role="menuitem" href="' + emailHref(data).replace(/&/g, "&amp;") + '">Email</a>' +
      '<button type="button" role="menuitem" class="share-copy">Copy link</button>' +
      '<button type="button" role="menuitem" class="share-close-sheet">Close</button>';
    return menu;
  }

  function updateMenuData(menu, data) {
    var links = menu.querySelectorAll('a[role="menuitem"]');
    if (links[0]) links[0].href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(data.url);
    if (links[1]) links[1].href = "https://x.com/intent/post?url=" + encodeURIComponent(data.url) + "&text=" + encodeURIComponent(data.title);
    if (links[2]) links[2].href = emailHref(data);
  }

  // Attach the share behaviour to one button. getData returns { title, url }.
  // Returns a small controller so the caller can close the menu when needed.
  function attach(btn, getData) {
    if (!btn || btn._shareAttached) return null;
    btn._shareAttached = true;
    var dataFor = typeof getData === "function" ? getData : function () { return getData; };

    var wrap = btn.parentNode && btn.parentNode.classList.contains("share-wrap") ? btn.parentNode : null;
    if (!wrap) {
      wrap = document.createElement("span");
      wrap.className = "share-wrap";
      btn.parentNode.insertBefore(wrap, btn);
      wrap.appendChild(btn);
    }

    var initialData = dataFor() || shareData();
    var menu = buildMenu(initialData);
    wrap.appendChild(menu);
    var copyBtn = menu.querySelector(".share-copy");
    var closeSheetBtn = menu.querySelector(".share-close-sheet");
    var handle = menu.querySelector(".share-sheet-handle");
    var copyResetTimer = 0;

    // role="menu" promises arrow-key behaviour, so the items are walked
    // with Up/Down (Home/End jump to the ends). Tab closes the desktop menu;
    // in the phone bottom sheet it cycles inside the sheet instead. The Close
    // item only exists on screen in the sheet, so it is left out on desktop.
    function menuItems() {
      return Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]')).filter(function (item) {
        return item.getClientRects().length > 0;
      });
    }

    function focusItem(index) {
      var items = menuItems();
      if (!items.length) return;
      var wrapped = ((index % items.length) + items.length) % items.length;
      items[wrapped].focus();
    }

    function setOpen(open) {
      if (open) {
        window.clearTimeout(copyResetTimer);
        copyBtn.textContent = "Copy link";
        menu.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        updateMenuData(menu, dataFor() || initialData);
        if (isSheetMode()) {
          menu.classList.add("is-sheet");
          if (menu.parentNode !== document.body) document.body.appendChild(menu);
          showSheetBackdrop(menu, function () {
            setOpen(false);
            btn.focus();
          });
        } else {
          menu.classList.remove("is-sheet");
          if (menu.parentNode !== wrap) wrap.appendChild(menu);
        }
        // Opening the menu moves focus to its first item, as a menu should.
        focusItem(0);
      } else {
        menu.hidden = true;
        btn.setAttribute("aria-expanded", "false");
        menu.classList.remove("is-dragging", "is-snapping");
        menu.style.transform = "";
        if (menu.classList.contains("is-sheet")) {
          menu.classList.remove("is-sheet");
          if (hideSheetBackdrop(menu)) restoreBackground();
          if (menu.parentNode !== wrap) wrap.appendChild(menu);
        }
      }
    }

    btn.addEventListener("click", function () {
      var data = dataFor() || initialData;
      if (navigator.share) {
        navigator.share(data).then(function () {
          markShared(btn);
        }, function () { /* cancelled */ });
        return;
      }
      setOpen(menu.hidden);
    });

    btn.addEventListener("keydown", function (e) {
      if (menu.hidden && e.key === "ArrowDown") {
        e.preventDefault();
        setOpen(true);
      }
    });

    menu.addEventListener("keydown", function (e) {
      var items = menuItems();
      var index = items.indexOf(document.activeElement);

      if (e.key === "ArrowDown") {
        e.preventDefault();
        focusItem(index + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        focusItem(index - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        focusItem(0);
      } else if (e.key === "End") {
        e.preventDefault();
        focusItem(items.length - 1);
      } else if (e.key === "Tab") {
        if (menu.classList.contains("is-sheet")) {
          e.preventDefault();
          var nextIndex = index < 0
            ? (e.shiftKey ? items.length - 1 : 0)
            : index + (e.shiftKey ? -1 : 1);
          focusItem(nextIndex);
        } else {
          // Leaving the desktop menu closes it, so it is not left open behind focus.
          setOpen(false);
        }
      }
    });

    copyBtn.addEventListener("click", function () {
      var data = dataFor() || initialData;
      copyLink(data.url, function () {
        copyBtn.textContent = "Link copied!";
        markShared(btn);
        showToast("Link copied to clipboard!");
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(function () {
          copyBtn.textContent = "Copy link";
          if (!menu.hidden) setOpen(false);
        }, 1500);
      }, function () {
        showToast("Could not copy. Select the link and copy it.");
      });
    });

    if (closeSheetBtn) {
      closeSheetBtn.addEventListener("click", function () {
        setOpen(false);
        btn.focus();
      });
    }

    menu.addEventListener("click", function (e) {
      if (e.target.tagName === "A") setOpen(false);
    });

    document.addEventListener("click", function (e) {
      if (!wrap.contains(e.target) && !menu.contains(e.target)) setOpen(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); }
    });

    // Drag the grab handle down to close the phone bottom sheet. A short drag
    // (or a cancelled touch) springs back; reduced-motion visitors keep the
    // plain close controls and the sheet opens at once with no drag gesture.
    function canDrag() {
      return isSheetMode() && !menu.hidden && menu.classList.contains("is-sheet") &&
        !prefersReducedMotion();
    }

    var drag = null;

    function endDrag(e, cancelled) {
      if (!drag) return;
      var g = drag;
      drag = null;
      var touch = e.changedTouches && e.changedTouches[0];
      var dy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
      menu.classList.remove("is-dragging");
      var threshold = Math.min(140, window.innerHeight * 0.18);
      if (!cancelled && dy > threshold) {
        setOpen(false);
      } else {
        menu.style.transform = "";
        menu.classList.add("is-snapping");
        window.setTimeout(function () {
          menu.classList.remove("is-snapping");
        }, 320);
      }
    }

    if (handle) {
      handle.addEventListener("touchstart", function (e) {
        if (!canDrag() || e.touches.length !== 1) return;
        drag = { startY: e.touches[0].clientY, lastDy: 0 };
        menu.classList.remove("is-snapping");
        menu.classList.add("is-dragging");
      }, { passive: true });

      handle.addEventListener("touchmove", function (e) {
        if (!drag || e.touches.length !== 1) return;
        var dy = Math.max(0, e.touches[0].clientY - drag.startY);
        drag.lastDy = dy;
        if (e.cancelable) e.preventDefault();
        menu.style.transform = "translateY(" + dy + "px)";
      }, { passive: false });

      handle.addEventListener("touchend", function (e) { endDrag(e, false); }, { passive: true });
      handle.addEventListener("touchcancel", function (e) { endDrag(e, true); }, { passive: true });
    }

    if (sheetMedia) {
      var onMediaChange = function () {
        if (!sheetMedia.matches && !menu.hidden && menu.classList.contains("is-sheet")) setOpen(false);
      };
      if (typeof sheetMedia.addEventListener === "function") sheetMedia.addEventListener("change", onMediaChange);
      else if (typeof sheetMedia.addListener === "function") sheetMedia.addListener(onMediaChange);
    }

    return { close: function () { setOpen(false); } };
  }

  window.GCCShare = {
    attach: attach,
    copyLink: copyLink,
    showToast: showToast
  };

  function init() {
    var buttons = document.querySelectorAll(".social-btn.share");
    Array.prototype.forEach.call(buttons, function (btn) {
      attach(btn, shareData);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
