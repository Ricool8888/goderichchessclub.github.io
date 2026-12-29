/* Offline cache for every page of the Goderich Chess Club website.
 *
 * All 12 content pages and the five error pages are saved in the visitor's
 * browser, together with the shared files they need (stylesheet, every script
 * a page loads, data files, search index, logos, tournament images, scoresheet
 * PDF, book covers, vendor chess libraries and social icons). Gallery photos
 * stay online-only. The cache version below is a hash of the files in PRECACHE
 * and is updated by scripts/stamp-sw.mjs on every change, so a deploy installs
 * a fresh cache and deletes the old one. Nothing leaves the visitor's device.
 *
 * scripts/stamp-sw.mjs checks that every .html page and every local script the
 * pages load is in PRECACHE. Run it after changing any cached file.
 */
const CACHE_PREFIX = "gcc-offline-";
const CACHE_VERSION = "2299acdcbab7";

const OFFLINE_PAGES = [
  "/",
  "/about",
  "/accessibility",
  "/books-for-sale",
  "/events-calendar",
  "/faq",
  "/gallery",
  "/merch",
  "/posts-and-news",
  "/privacy",
  "/sponsors",
  "/tournaments",
  "/400.html",
  "/403.html",
  "/404.html",
  "/500.html",
  "/503.html"
];

const PRECACHE = [
  "/",
  "/about",
  "/accessibility",
  "/books-for-sale",
  "/events-calendar",
  "/faq",
  "/gallery",
  "/merch",
  "/posts-and-news",
  "/privacy",
  "/sponsors",
  "/tournaments",
  "/400.html",
  "/403.html",
  "/404.html",
  "/500.html",
  "/503.html",
  "/favicon.ico",
  "/assets/style.css",
  "/assets/logos/gcc-header-logo.webp",
  "/assets/logos/Goderich%20Chess%20Club%20smaller%20logo%20rounded.png",
  "/assets/logos/favicon-192.png",
  "/assets/logos/apple-touch-icon.png",
  "/assets/tournaments/cfc.png",
  "/assets/tournaments/google_form.png",
  "/assets/downloads/goderich-chess-club-scoresheet.pdf",
  "/assets/image-protection.js",
  "/assets/external-links.js",
  "/assets/preferences.js",
  "/assets/theme.js",
  "/assets/share.js",
  "/assets/last-updated.js",
  "/assets/nav.js",
  "/assets/press.js",
  "/assets/back-to-top.js",
  "/assets/live-search.js",
  "/assets/shortcuts.js",
  "/assets/clean-urls.js",
  "/assets/offline.js",
  "/assets/filter-sheet.js",
  "/assets/magnetic.js",
  "/assets/spotlight.js",
  "/assets/copy.js",
  "/assets/action-feedback.js",
  "/assets/print.js",
  "/assets/banner.js",
  "/assets/map-facade.js",
  "/assets/puzzle-loader.js",
  "/assets/puzzle.js",
  "/assets/live-eval.js",
  "/assets/live-game.js",
  "/assets/ics.js",
  "/assets/calendar.js",
  "/assets/read-aloud.js",
  "/assets/read-along.js",
  "/assets/tournament-checklist.js",
  "/assets/blog.js",
  "/assets/faq.js",
  "/assets/gallery.js",
  "/assets/books.js",
  "/assets/tournaments.js",
  "/assets/merch.js",
  "/assets/odometers.js",
  "/assets/timeline.js",
  "/assets/home-tabs.js",
  "/assets/meetings.json",
  "/assets/closures.json",
  "/assets/tournaments.json",
  "/assets/events.json",
  "/assets/banner.json",
  "/assets/search-index.json",
  "/assets/last-updated.json",
  "/assets/books/images/Back%20to%20Basics:%20Strategy.jpg",
  "/assets/books/images/Checkmate.jpg",
  "/assets/books/images/Chess%20Movies%201.jpg",
  "/assets/books/images/Chess%20Movies%202.jpg",
  "/assets/books/images/Dvoretsky's%20Endgame%20Manual.jpg",
  "/assets/books/images/How%20Not%20to%20Play%20Chess.jpg",
  "/assets/books/images/How%20to%20Think%20in%20Chess.jpg",
  "/assets/books/images/My%20Best%20Games%20of%20Chess%201905-1954.jpg",
  "/assets/books/images/The%20Art%20of%20Sacrifice%20in%20Chess.jpg",
  "/assets/books/images/The%20Exchange%20Sacrifice.jpg",
  "/assets/books/images/Why%20You%20Lose%20at%20Chess.jpg",
  "/assets/books/images/Your%20First%20Chess%20Lessons.jpg",
  "/assets/vendor/chessground.js",
  "/assets/vendor/chess.js",
  "/assets/vendor/chessground.base.css",
  "/assets/vendor/chessground.brown.css",
  "/assets/vendor/chessground.cburnett.css",
  "/assets/icons/facebook.svg",
  "/assets/icons/instagram.svg",
  "/assets/icons/chess-com.svg",
  "/assets/icons/worldchess.png",
  "/assets/icons/lichess.svg",
  "/assets/icons/share.svg"
];

const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const PRECACHE_PATHS = PRECACHE.map((url) => new URL(url, self.location.origin).pathname);

function normalizePath(pathname) {
  if (pathname.length > 1) {
    pathname = pathname.replace(/\/+$/, "");
    if (!pathname) pathname = "/";
  }
  return pathname;
}

// Maps a page address, including /index.html and /faq.html style aliases, to
// the cache key that holds its saved copy. Returns null for other addresses.
function offlineCachePath(path) {
  if (path === "/index.html") return "/";
  if (OFFLINE_PAGES.indexOf(path) !== -1) return path;
  if (path.length > 5 && path.endsWith(".html")) {
    const bare = path.slice(0, -5);
    if (OFFLINE_PAGES.indexOf(bare) !== -1) return bare;
  }
  return null;
}

function pageFromCache(cachePath, request) {
  return caches.open(CACHE_NAME).then((cache) => {
    return cache.match(cachePath).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) cache.put(cachePath, response.clone());
        return response;
      });
    });
  });
}

function assetFromCache(pathname, request) {
  return caches.open(CACHE_NAME).then((cache) => {
    return cache.match(pathname).then((cached) => {
      if (cached) return cached;
      return fetch(request);
    });
  });
}

function networkOr404(request) {
  return fetch(request).catch(() => {
    return caches.open(CACHE_NAME).then((cache) => {
      return cache.match("/404.html").then((cached) => {
        if (cached) {
          return new Response(cached.body, {
            status: 404,
            statusText: "Not Found",
            headers: cached.headers
          });
        }
        return new Response("Offline", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      });
    });
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(PRECACHE.map((url) => {
        return fetch(new Request(url, { cache: "reload" })).then((response) => {
          if (!response.ok) throw new Error("Offline precache failed: " + url + " (" + response.status + ")");
          return cache.put(url, response);
        });
      }));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(keys.filter((key) => {
        return key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME;
      }).map((key) => caches.delete(key)));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const path = normalizePath(url.pathname);

  if (request.mode === "navigate") {
    const cachePath = offlineCachePath(path);
    if (cachePath) {
      event.respondWith(pageFromCache(cachePath, request));
    } else {
      event.respondWith(networkOr404(request));
    }
    return;
  }

  if (PRECACHE_PATHS.indexOf(url.pathname) !== -1) {
    event.respondWith(assetFromCache(url.pathname, request));
  }
});
