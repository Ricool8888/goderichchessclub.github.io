(function () {
  "use strict";

  // Registers the offline cache for every page of the site and shows a clear
  // badge when the visitor is offline. Everything stays in the visitor's
  // browser: no account, no tracking and no saved preference.

  var script = document.currentScript;
  var swUrl = "/sw.js";
  if (script && script.src) {
    try { swUrl = new URL("../sw.js", script.src).pathname; } catch (e) {}
  }

  var badge = null;
  var basePath = swUrl.replace(/sw\.js$/, "");
  var offlineEvent = navigator.onLine === false;
  var probeId = 0;
  var retryTimer = 0;

  function isOffline() {
    return offlineEvent || navigator.onLine === false;
  }

  function buildBadge() {
    if (badge || !document.body) return;
    badge = document.createElement("div");
    badge.className = "offline-badge";
    badge.setAttribute("role", "status");
    badge.setAttribute("aria-live", "polite");
    badge.setAttribute("aria-atomic", "true");
    badge.hidden = true;
    badge.textContent = "Offline: showing saved pages";
    document.body.appendChild(badge);
  }

  function updateBadge() {
    if (!badge) buildBadge();
    if (!badge) return;
    var offline = isOffline();
    badge.hidden = !offline;
    if (offline) {
      var saved = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
      badge.textContent = saved ? "Offline: showing saved pages" : "Offline: check your connection";
      startOfflineRetry();
    } else {
      stopOfflineRetry();
    }
  }

  // If the connection returns while the badge is visible, check again every
  // few seconds (and when the tab gets focus) instead of waiting for a browser
  // online event that may never fire on a page restored from the cache.
  function startOfflineRetry() {
    if (retryTimer || !window.setInterval) return;
    retryTimer = window.setInterval(probeConnection, 2500);
  }

  function stopOfflineRetry() {
    if (!retryTimer) return;
    window.clearInterval(retryTimer);
    retryTimer = 0;
  }

  // Some browsers keep navigator.onLine true on a dropped connection. A tiny
  // same-origin request checks the real connection without blocking the page;
  // the service worker does not cache robots.txt, so a failure means offline.
  function probeConnection() {
    if (!window.fetch) return;
    probeId += 1;
    var id = probeId;
    try {
      fetch(basePath + "robots.txt", { method: "HEAD", cache: "no-store" }).then(function () {
        if (id !== probeId) return;
        offlineEvent = false;
        updateBadge();
      }).catch(function () {
        if (id !== probeId) return;
        offlineEvent = true;
        updateBadge();
      });
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buildBadge);
  } else {
    buildBadge();
  }

  window.addEventListener("online", function () {
    offlineEvent = false;
    updateBadge();
    probeConnection();
  });
  window.addEventListener("offline", function () {
    probeId += 1;
    offlineEvent = true;
    updateBadge();
  });
  window.addEventListener("focus", probeConnection);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) probeConnection();
  });

  if ("serviceWorker" in navigator) {
    if (navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener("controllerchange", updateBadge);
    }
    window.addEventListener("load", function () {
      probeConnection();
      navigator.serviceWorker.register(swUrl, { scope: "/" }).then(function (registration) {
        // A newer cache version may have been deployed since this tab opened.
        if (registration && registration.update) {
          try { registration.update().catch(function () {}); } catch (e) {}
        }
        updateBadge();
      }).catch(function () {
        updateBadge();
      });
    });
  } else {
    window.addEventListener("load", probeConnection);
  }

  updateBadge();
})();
