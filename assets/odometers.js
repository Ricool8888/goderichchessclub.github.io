(function () {
  "use strict";

  // Four number odometers on the About page. Each card reads its number from
  // the same place the site already keeps it, so adding a tournament, sponsor
  // or meetup changes the count without a hand edit here:
  //   tournaments - every entry in assets/tournaments.json (Upcoming + Past)
  //   days        - days since the club's founding date
  //   meetups     - weekly meetings from assets/meetings.json, minus closures
  //   sponsors    - corporate sponsor cards on sponsors.html
  var FOUNDING_DATE = "2026-01-20";
  var TOURNAMENTS_URL = "assets/tournaments.json";
  var MEETINGS_URL = "assets/meetings.json";
  var CLOSURES_URL = "assets/closures.json";
  var SPONSORS_URL = "sponsors.html";

  var cards = {};

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function parseIso(iso) {
    var parts = String(iso || "").split("-");
    if (parts.length !== 3) return NaN;
    return Date.UTC(+parts[0], +parts[1] - 1, +parts[2]);
  }

  function addDays(iso, days) {
    var d = new Date(parseIso(iso) + days * 86400000);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function daysBetween(startIso, endIso) {
    var start = parseIso(startIso);
    var end = parseIso(endIso);
    if (isNaN(start) || isNaN(end) || end <= start) return 0;
    return Math.round((end - start) / 86400000);
  }

  // "Now" in the club's own time zone (America/Toronto), so a meeting counts
  // as held only after its end time and a visitor in another zone sees the
  // same count.
  function torontoNow() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      }).formatToParts(new Date());
      var map = {};
      parts.forEach(function (part) { map[part.type] = part.value; });
      return {
        iso: map.year + "-" + map.month + "-" + map.day,
        minutes: ((+map.hour % 24) * 60) + (+map.minute)
      };
    } catch (e) {
      var now = new Date();
      return {
        iso: now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()),
        minutes: now.getHours() * 60 + now.getMinutes()
      };
    }
  }

  function timeToMinutes(value) {
    var match = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
    if (!match) return null;
    return (+match[1]) * 60 + (+match[2]);
  }

  // Count every weekly meeting on the events calendar that has already ended,
  // from the club's founding date up to now, skipping closure nights.
  function countMeetups(meetingsData, closuresData, now) {
    var meetings = (meetingsData && meetingsData.meetings) || [];
    var closed = {};
    ((closuresData && closuresData.closures) || []).forEach(function (c) {
      if (c && c.date) closed[c.date] = true;
    });

    var startIso = null;
    meetings.forEach(function (m) {
      var start = m.calendarStartDate || m.firstDate || FOUNDING_DATE;
      if (start < FOUNDING_DATE) start = FOUNDING_DATE;
      if (!startIso || start < startIso) startIso = start;
    });
    if (!meetings.length || !startIso) return 0;

    var count = 0;
    for (var iso = startIso; iso <= now.iso; iso = addDays(iso, 1)) {
      if (closed[iso]) continue;
      var day = new Date(parseIso(iso)).getUTCDay();
      meetings.forEach(function (m) {
        if (m.dayOfWeek !== day) return;
        var start = m.calendarStartDate || m.firstDate || FOUNDING_DATE;
        if (iso < start || iso < FOUNDING_DATE) return;
        if (iso === now.iso) {
          var endMinutes = timeToMinutes(m.end || m.start);
          if (endMinutes === null || now.minutes < endMinutes) return;
        }
        count += 1;
      });
    }
    return count;
  }

  function countTournaments(list) {
    return Array.isArray(list) ? list.length : 0;
  }

  function countSponsors(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    // The corporate sponsor section is a sponsor grid without the
    // tier-community class; Community Supporters are plain names in one card.
    return doc.querySelectorAll(".sponsor-tier .sponsor-grid:not(.tier-community) .sponsor-card").length;
  }

  function getJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error("Could not load " + url);
      return res.json();
    });
  }

  function getText(url) {
    return fetch(url, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error("Could not load " + url);
      return res.text();
    });
  }

  function setupCard(key, el, fallback) {
    var card = el.closest ? el.closest(".stat-card") : null;
    var sr = card ? card.querySelector(".odometer-sr") : null;
    var state = {
      el: el,
      sr: sr,
      value: fallback,
      hasValue: false,
      visible: false,
      rolled: false
    };
    cards[key] = state;

    if (window.IntersectionObserver && card) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          state.visible = true;
          observer.disconnect();
          if (state.hasValue) roll(state);
        });
      }, { threshold: 0.35 });
      observer.observe(card);
    } else {
      state.visible = true;
    }
  }

  function setValue(key, value) {
    var state = cards[key];
    if (!state || typeof value !== "number" || !isFinite(value)) return;
    value = Math.max(0, Math.round(value));
    state.value = value;
    state.hasValue = true;
    if (state.sr) state.sr.textContent = String(value);
    if (state.visible) roll(state);
  }

  function buildDigit(target, delayMs) {
    var digit = document.createElement("span");
    digit.className = "odometer-digit";

    var strip = document.createElement("span");
    strip.className = "odometer-strip";
    for (var n = 0; n <= 9; n++) {
      var cell = document.createElement("span");
      cell.textContent = String(n);
      strip.appendChild(cell);
    }
    if (delayMs) strip.style.transitionDelay = delayMs + "ms";

    digit.appendChild(strip);
    return { digit: digit, strip: strip, target: target };
  }

  function roll(state) {
    if (!state || state.rolled) return;
    state.rolled = true;

    var text = String(state.value);
    var el = state.el;
    el.textContent = "";

    var pieces = [];
    var last = text.length - 1;
    for (var i = 0; i < text.length; i++) {
      var piece = buildDigit(+text.charAt(i), (last - i) * 60);
      pieces.push(piece);
      el.appendChild(piece.digit);
    }

    function finish() {
      pieces.forEach(function (piece) {
        piece.strip.style.transform = "translateY(-" + piece.target + "em)";
      });
    }

    if (prefersReducedMotion()) {
      pieces.forEach(function (piece) { piece.strip.style.transition = "none"; });
      finish();
      return;
    }

    // Wait for the starting 0 position to paint, then roll each column.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(finish);
    });
  }

  function init() {
    document.querySelectorAll("[data-odometer]").forEach(function (el) {
      var key = el.getAttribute("data-odometer");
      var fallback = parseInt(el.getAttribute("data-fallback") || el.textContent, 10);
      setupCard(key, el, isNaN(fallback) ? 0 : fallback);
    });

    if (!Object.keys(cards).length) return;

    var now = torontoNow();
    setValue("days", daysBetween(FOUNDING_DATE, now.iso));

    getJson(TOURNAMENTS_URL).then(function (list) {
      setValue("tournaments", countTournaments(list));
    }).catch(function () {
      setValue("tournaments", cards.tournaments ? cards.tournaments.value : 0);
    });

    Promise.all([getJson(MEETINGS_URL), getJson(CLOSURES_URL)]).then(function (results) {
      setValue("meetups", countMeetups(results[0], results[1], now));
    }).catch(function () {
      setValue("meetups", cards.meetups ? cards.meetups.value : 0);
    });

    getText(SPONSORS_URL).then(function (html) {
      var total = countSponsors(html);
      if (!total) throw new Error("No corporate sponsor cards found");
      setValue("sponsors", total);
    }).catch(function () {
      setValue("sponsors", cards.sponsors ? cards.sponsors.value : 0);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
