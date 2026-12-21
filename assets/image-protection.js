(function () {
  "use strict";

  // Block the usual ways to save or copy a site image from the page:
  // right-click Save image as, the phone long-press image menu, dragging
  // and selecting. The stylesheet sets pointer-events: none on every img
  // and turns off callouts and selection; Chrome hides image menu items
  // for an image that ignores the pointer. This script sets
  // draggable="false", marks each image's parent with data-image-guard
  // (except body for the book preview), watches for new images, and
  // cancels the context menu, dragstart and selectstart when the event
  // point is on a visible image. Keyboard context menus are left alone.
  //
  // Limits: the browser must receive each image to show it. No page script
  // can stop screenshots, printing or saving the page, browser developer
  // tools, or opening an image file address directly.

  var lastTouch = { x: -1, y: -1, time: 0 };
  var TOUCH_WINDOW = 2000; // ms - long-press menus fire during this time

  function pointOnImage(x, y) {
    if (typeof x !== "number" || typeof y !== "number") return false;
    if (!isFinite(x) || !isFinite(y)) return false;
    var images = document.images || [];
    for (var i = 0; i < images.length; i++) {
      var img = images[i];
      if (!img.getClientRects || !img.getClientRects().length) continue;
      var rect = img.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
    }
    return false;
  }

  function eventPointOnImage(event) {
    var x = event.clientX;
    var y = event.clientY;
    // A touch long-press menu can report 0,0 on some browsers. Use the last
    // finger point instead when it happened a moment ago.
    if (lastTouch.time && (Date.now() - lastTouch.time) < TOUCH_WINDOW && (!x && !y)) {
      x = lastTouch.x;
      y = lastTouch.y;
    }
    return pointOnImage(x, y);
  }

  // Shift+F10 and the menu key set button to -1 in Chromium, even when
  // pointerType says "mouse", and button 0 with no pointer type in some
  // browsers. Do not cancel them; they never offer Save image as.
  function isKeyboardMenu(event) {
    if (event.button === -1) return true;
    if (event.button === 2) return false;
    if (lastTouch.time && (Date.now() - lastTouch.time) < TOUCH_WINDOW) return false;
    var pointerType = typeof event.pointerType === "string" ? event.pointerType : "";
    if (pointerType === "touch" || pointerType === "pen" || pointerType === "mouse") return false;
    return event.button === 0 && event.detail === 0;
  }

  function protectImage(img) {
    if (!img || img.tagName !== "IMG") return;
    if (img.getAttribute("draggable") !== "false") img.setAttribute("draggable", "false");
    var parent = img.parentElement;
    if (parent && parent !== document.body && parent !== document.documentElement &&
        !parent.hasAttribute("data-image-guard")) {
      parent.setAttribute("data-image-guard", "");
    }
  }

  function scanImages(root) {
    var scope = root || document;
    if (!scope.querySelectorAll) return;
    Array.prototype.forEach.call(scope.querySelectorAll("img"), protectImage);
  }

  function rememberTouch(event) {
    var touch = event.touches && event.touches[0];
    if (!touch && event.changedTouches && event.changedTouches[0]) touch = event.changedTouches[0];
    if (!touch) return;
    lastTouch.x = touch.clientX;
    lastTouch.y = touch.clientY;
    lastTouch.time = Date.now();
  }

  document.addEventListener("contextmenu", function (event) {
    if (event.defaultPrevented || isKeyboardMenu(event)) return;
    var target = event.target;
    if ((target && target.tagName === "IMG") || eventPointOnImage(event)) {
      event.preventDefault();
    }
  }, true);

  document.addEventListener("dragstart", function (event) {
    var target = event.target;
    if ((target && target.tagName === "IMG") || eventPointOnImage(event)) {
      event.preventDefault();
    }
  }, true);

  document.addEventListener("selectstart", function (event) {
    if (eventPointOnImage(event)) event.preventDefault();
  }, true);

  document.addEventListener("touchstart", rememberTouch, { capture: true, passive: true });
  document.addEventListener("touchmove", rememberTouch, { capture: true, passive: true });

  function init() {
    scanImages(document);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // Gallery thumbnails and the book cover hover preview are added after the
  // page loads. Mark them and their parents too.
  if (window.MutationObserver && document.documentElement) {
    new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (!node || node.nodeType !== 1) continue;
          if (node.tagName === "IMG") protectImage(node);
          else scanImages(node);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
