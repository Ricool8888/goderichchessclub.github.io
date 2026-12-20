(function () {
  "use strict";

  // Share buttons: the one in the social row and the Share button on an open
  // blog post. Uses the device share sheet where the browser has one (phones,
  // most desktops); otherwise opens a small menu with Facebook, X and
  // copy-link options. Copying shows the same toast as the copy buttons, and
  // the button shows a brief checkmark after a successful share or copy.

  var toast = null;
  var toastShowTimer = 0;
  var toastHideTimer = 0;

  function shareData() {
    return { title: document.title, url: window.location.href };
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

  function buildMenu(data) {
    var url = encodeURIComponent(data.url);
    var text = encodeURIComponent(data.title);
    var menu = document.createElement("div");
    menu.className = "share-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Share options");
    menu.hidden = true;
    menu.innerHTML =
      '<a role="menuitem" href="https://www.facebook.com/sharer/sharer.php?u=' + url + '" target="_blank" rel="noopener noreferrer">Facebook</a>' +
      '<a role="menuitem" href="https://x.com/intent/post?url=' + url + '&text=' + text + '" target="_blank" rel="noopener noreferrer">X</a>' +
      '<button type="button" role="menuitem" class="share-copy">Copy link</button>';
    return menu;
  }

  function updateMenuData(menu, data) {
    var links = menu.querySelectorAll('a[role="menuitem"]');
    if (links[0]) links[0].href = "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(data.url);
    if (links[1]) links[1].href = "https://x.com/intent/post?url=" + encodeURIComponent(data.url) + "&text=" + encodeURIComponent(data.title);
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

    // role="menu" promises arrow-key behaviour, so the items are walked
    // with Up/Down (Home/End jump to the ends) and Tab closes the menu.
    function menuItems() {
      return Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]'));
    }

    function focusItem(index) {
      var items = menuItems();
      if (!items.length) return;
      var wrapped = ((index % items.length) + items.length) % items.length;
      items[wrapped].focus();
    }

    function setOpen(open) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      // Opening the menu moves focus to its first item, as a menu should.
      if (open) {
        updateMenuData(menu, dataFor() || initialData);
        focusItem(0);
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
        // Leaving the menu closes it, so it is not left open behind focus.
        setOpen(false);
      }
    });

    copyBtn.addEventListener("click", function () {
      var data = dataFor() || initialData;
      copyLink(data.url, function () {
        copyBtn.textContent = "Link copied!";
        markShared(btn);
        showToast("Link copied to clipboard!");
        setTimeout(function () { copyBtn.textContent = "Copy link"; setOpen(false); }, 1500);
      }, function () {
        showToast("Could not copy. Select the link and copy it.");
      });
    });

    menu.addEventListener("click", function (e) {
      if (e.target.tagName === "A") setOpen(false);
    });

    document.addEventListener("click", function (e) {
      if (!wrap.contains(e.target)) setOpen(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !menu.hidden) { setOpen(false); btn.focus(); }
    });

    return { close: function () { setOpen(false); } };
  }

  window.GCCShare = { attach: attach, shareData: shareData };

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
