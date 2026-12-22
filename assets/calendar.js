(function () {
  "use strict";

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  var MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  var WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var TIMEZONE_LABEL = "Eastern Time";

  var VIEW_KEY = "gcc-calendar-view";
  // One ordered list owns the legend keys and the names used in ?show=.
  var FILTER_DEFS = [
    ["tuesday", "tuesday"],
    ["friday", "friday"],
    ["events", "tournaments"],
    ["closures", "closures"]
  ];
  var FILTER_KEYS = FILTER_DEFS.map(function (entry) { return entry[0]; });
  var FILTER_URL_NAMES = {};
  var URL_FILTER_KEYS = {};
  FILTER_DEFS.forEach(function (entry) {
    FILTER_URL_NAMES[entry[0]] = entry[1];
    URL_FILTER_KEYS[entry[1]] = entry[0];
  });
  URL_FILTER_KEYS.events = "events";

  var state = {
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(),
    view: initialView(),
    // Set only when the page opened from a ?date= link, so closing that day
    // drops the one-off date while keeping the month, view and filters.
    linkedDateIso: null,
    // Which kinds of day the calendar draws. The legend buttons turn these
    // on and off; closures still hide a weekly meeting even when closure
    // markers are turned off, so a closed night never looks open.
    filters: {
      tuesday: true,
      friday: true,
      events: true,
      closures: true
    },
    publishedEvents: [],
    // The weekly Tuesday and Friday meetings, from assets/meetings.json - the
    // same file the .ics downloads and the structured data are built from.
    meetings: [],
    // "YYYY-MM-DD" -> closure reason, from assets/closures.json
    closures: {},
    // Which day button in the month grid is in the tab order.
    gridFocusIso: null,
    // The day last opened in the detail dialog, drawn with a clear ring.
    selectedIso: null
  };

  var viewThumb = null;
  var viewToggle = null;

  // A visitor's last choice wins; otherwise small screens start in list
  // view, where the month grid gets cramped.
  function initialView() {
    var saved = null;
    try { saved = window.localStorage.getItem(VIEW_KEY); } catch (e) { /* storage unavailable */ }
    if (saved === "month" || saved === "list") return saved;
    return window.matchMedia && window.matchMedia("(max-width: 640px)").matches ? "list" : "month";
  }

  function setView(view) {
    if (state.view === view) {
      syncMonthPicker();
      return;
    }
    state.view = view;
    state.linkedDateIso = null;
    try { window.localStorage.setItem(VIEW_KEY, view); } catch (e) { /* storage unavailable */ }
    render();
    writeUrl("push");
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function toISODate(y, m, d) {
    return y + "-" + pad(m + 1) + "-" + pad(d);
  }

  function fetchPublishedEvents() {
    return fetch("assets/events.json")
      .then(function (res) { if (!res.ok) throw new Error("no events file"); return res.json(); })
      .catch(function () { return []; });
  }

  /*
   * Tournaments are read from assets/tournaments.json - the same file that
   * writes the tournament cards - so a date, venue or title is only ever
   * typed once. events.json is left for events that are not tournaments
   * (a simul, a guest speaker, a club social).
   */
  function fetchTournaments() {
    return fetch("assets/tournaments.json")
      .then(function (res) { if (!res.ok) throw new Error("no tournaments file"); return res.json(); })
      .catch(function () { return []; });
  }

  function tournamentsAsEvents(list) {
    return (list || []).map(function (t) {
      if (!t || !t.date || !t.title) return null;

      var details = String(t.description || "").replace(/\*\*/g, "").trim();

      return {
        id: t.id,
        date: t.date,
        time: t.time || "",
        title: t.title,
        location: String(t.location || "").trim(),
        description: details
      };
    }).filter(Boolean);
  }

  function fetchClosures() {
    return fetch("assets/closures.json")
      .then(function (res) { if (!res.ok) throw new Error("no closures file"); return res.json(); })
      .then(function (data) {
        var map = {};
        ((data && data.closures) || []).forEach(function (c) {
          if (c && c.date) map[c.date] = c.reason || "Club closed";
        });
        return map;
      })
      .catch(function () { return {}; });
  }

  /*
   * assets/meetings.json is the single copy of the weekly meeting details:
   * day, time, venue, address. calendarStartDate is the night the meeting
   * began (null = as long as the calendar goes back); firstDate is the first
   * occurrence a calendar app is told about.
   */
  function fetchMeetings() {
    return fetch("assets/meetings.json")
      .then(function (res) { if (!res.ok) throw new Error("no meetings file"); return res.json(); })
      .then(function (data) { return (data && data.meetings) || []; })
      .catch(function (err) {
        console.warn("calendar.js: could not load assets/meetings.json", err);
        return [];
      });
  }

  function eventsForDate(iso) {
    return state.publishedEvents.filter(function (e) { return e.date === iso; });
  }

  function closureForDate(iso) {
    return state.closures[iso] || null;
  }

  function recurringEventsForDate(iso, dayOfWeek) {
    // A closure overrides the weekly meeting, so the calendar never
    // advertises a club night on a day the club is closed.
    if (state.closures[iso]) return [];
    return state.meetings.filter(function (r) {
      if (r.dayOfWeek !== dayOfWeek) return false;
      if (r.calendarStartDate && iso < r.calendarStartDate) return false;
      return true;
    });
  }

  function meetingFilterKey(meeting) {
    if (meeting.dayOfWeek === 2) return "tuesday";
    if (meeting.dayOfWeek === 5) return "friday";
    return null;
  }

  function visibleRecurringEventsForDate(iso, dayOfWeek) {
    return recurringEventsForDate(iso, dayOfWeek).filter(function (r) {
      var key = meetingFilterKey(r);
      return !key || state.filters[key];
    });
  }

  function visibleEventsForDate(iso) {
    return state.filters.events ? eventsForDate(iso) : [];
  }

  function visibleClosureForDate(iso) {
    return state.filters.closures ? closureForDate(iso) : null;
  }

  function hasHiddenFilters() {
    return Object.keys(state.filters).some(function (key) { return !state.filters[key]; });
  }

  function allFiltersOff() {
    return Object.keys(state.filters).every(function (key) { return !state.filters[key]; });
  }

  function render() {
    var label = document.getElementById("calendarMonthLabel");
    label.textContent = MONTH_NAMES[state.viewMonth] + " " + state.viewYear;
    syncMonthPicker();

    var isList = state.view === "list";
    document.getElementById("calendarGrid").hidden = isList;
    document.getElementById("calendarList").hidden = !isList;
    document.getElementById("monthViewBtn").setAttribute("aria-pressed", isList ? "false" : "true");
    document.getElementById("listViewBtn").setAttribute("aria-pressed", isList ? "true" : "false");
    updateViewThumb();

    var filterEmpty = document.getElementById("calendarFilterEmpty");
    if (filterEmpty) filterEmpty.hidden = !allFiltersOff();

    if (isList) renderList(); else renderGrid();
  }

  function renderGrid() {
    var grid = document.getElementById("calendarGrid");
    grid.innerHTML = "";
    grid.setAttribute("aria-labelledby", "calendarMonthLabel");

    function addRow() {
      var row = document.createElement("div");
      row.className = "calendar-row";
      row.setAttribute("role", "row");
      grid.appendChild(row);
      return row;
    }

    function emptyCell() {
      var cell = document.createElement("div");
      cell.setAttribute("role", "gridcell");
      return cell;
    }

    var headerRow = addRow();
    WEEKDAYS.forEach(function (w) {
      var el = document.createElement("div");
      el.className = "calendar-weekday";
      el.setAttribute("role", "columnheader");
      el.textContent = w;
      headerRow.appendChild(el);
    });

    var firstDay = new Date(state.viewYear, state.viewMonth, 1).getDay();
    var daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
    var today = new Date();
    var todayISO = toISODate(today.getFullYear(), today.getMonth(), today.getDate());
    var monthPrefix = state.viewYear + "-" + pad(state.viewMonth + 1) + "-";

    // Only one day button is in the tab order; the arrow keys move from it,
    // as the ARIA grid pattern expects. Start on today, or on the first of
    // the month when today is in a different month.
    if (!state.gridFocusIso || state.gridFocusIso.indexOf(monthPrefix) !== 0) {
      state.gridFocusIso = todayISO.indexOf(monthPrefix) === 0
        ? todayISO
        : monthPrefix + "01";
    }

    var week = addRow();

    for (var i = 0; i < firstDay; i++) {
      week.appendChild(emptyCell());
    }

    for (var d = 1; d <= daysInMonth; d++) {
      if (week.children.length === 7) week = addRow();

      var iso = toISODate(state.viewYear, state.viewMonth, d);
      var dayOfWeek = new Date(state.viewYear, state.viewMonth, d).getDay();
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "calendar-day";
      btn.dataset.iso = iso;
      btn.tabIndex = iso === state.gridFocusIso ? 0 : -1;
      if (iso === todayISO) btn.classList.add("today");
      if (iso === state.selectedIso) btn.classList.add("is-selected");

      var dayEvents = visibleEventsForDate(iso);
      var recurring = visibleRecurringEventsForDate(iso, dayOfWeek);
      var closure = visibleClosureForDate(iso);
      if (dayEvents.length || recurring.length || closure) btn.classList.add("has-event");

      // Special events (from events.json) take visual priority over a
      // recurring weekly meeting if a day happens to have both.
      if (closure) {
        btn.classList.add("day-closed");
      } else if (dayEvents.length) {
        btn.classList.add("day-special-event");
      } else if (recurring.some(function (r) { return r.cssClass === "recurring"; })) {
        btn.classList.add("day-tuesday-meeting");
      } else if (recurring.some(function (r) { return r.cssClass === "recurring-alt"; })) {
        btn.classList.add("day-friday-meeting");
      }

      var num = document.createElement("span");
      num.className = "day-number";
      num.textContent = d;
      btn.appendChild(num);

      recurring.forEach(function (r) {
        var dot = document.createElement("span");
        dot.className = "day-event-dot " + r.cssClass;
        dot.textContent = r.title;
        btn.appendChild(dot);
      });

      dayEvents.slice(0, 2).forEach(function (ev) {
        var dot = document.createElement("span");
        dot.className = "day-event-dot";
        dot.textContent = ev.title;
        btn.appendChild(dot);
      });

      if (closure) {
        var closedDot = document.createElement("span");
        closedDot.className = "day-event-dot closed";
        closedDot.textContent = "No meeting — " + closure.toLowerCase();
        btn.appendChild(closedDot);
      }

      var ariaLabel = MONTH_NAMES[state.viewMonth] + " " + d;
      if (closure) ariaLabel += ", no meeting, " + closure.toLowerCase();
      if (recurring.length) ariaLabel += ", " + recurring.map(function (r) { return r.title; }).join(", ");
      if (dayEvents.length) ariaLabel += ", " + dayEvents.length + " event(s)";
      btn.setAttribute("aria-label", ariaLabel);

      btn.addEventListener("click", function (isoDate, dow) {
        return function () { openDayModal(isoDate, dow); };
      }(iso, dayOfWeek));

      var cell = document.createElement("div");
      cell.setAttribute("role", "gridcell");
      cell.appendChild(btn);
      week.appendChild(cell);
    }

    // Complete the last week so every row has seven cells.
    while (week.children.length < 7) week.appendChild(emptyCell());
  }

  // Move the single tab stop to the given day button.
  function focusGridDay(btn) {
    var buttons = document.querySelectorAll("#calendarGrid .calendar-day");
    for (var i = 0; i < buttons.length; i++) buttons[i].tabIndex = -1;
    btn.tabIndex = 0;
    state.gridFocusIso = btn.dataset.iso;
    btn.focus();
  }

  // Mark the day chosen in the grid. The ring stays on it after the dialog
  // closes, so a visitor can see which day they checked.
  function selectDay(iso) {
    state.selectedIso = iso;
    var buttons = document.querySelectorAll("#calendarGrid .calendar-day");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle("is-selected", buttons[i].dataset.iso === iso);
    }
  }

  function parseISODate(iso) {
    var parts = iso.split("-");
    return new Date(+parts[0], +parts[1] - 1, +parts[2]);
  }

  function nextISODate(iso) {
    var d = parseISODate(iso);
    d.setDate(d.getDate() + 1);
    return toISODate(d.getFullYear(), d.getMonth(), d.getDate());
  }

  // One card for one day, or nothing when that day is quiet. Returns true
  // when a card was added, so the caller can tell whether the list is empty.
  function appendListDay(list, iso, todayISO) {
    var dateObj = parseISODate(iso);
    var recurring = visibleRecurringEventsForDate(iso, dateObj.getDay());
    var dayEvents = visibleEventsForDate(iso);
    var closure = visibleClosureForDate(iso);
    if (!recurring.length && !dayEvents.length && !closure) return false;

    var day = document.createElement("section");
    day.className = "calendar-list-day";
    if (iso === todayISO) day.classList.add("today");

    var head = document.createElement("div");
    head.className = "calendar-list-head";
    var heading = document.createElement("h3");
    heading.className = "calendar-list-date";
    var headingText = dateObj.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    heading.textContent = headingText;
    if (iso === todayISO) {
      var badge = document.createElement("span");
      badge.className = "calendar-list-today";
      badge.textContent = "Today";
      heading.appendChild(badge);
    }
    head.appendChild(heading);
    if (window.GCCCopy && window.GCCCopy.copyLinkButton) {
      var listCopy = window.GCCCopy.copyLinkButton({
        className: "calendar-list-copy",
        label: "Copy link",
        ariaLabel: "Copy link to " + headingText,
        getUrl: function (dateIso) {
          return function () {
            return window.location.origin + window.location.pathname + "?date=" + encodeURIComponent(dateIso);
          };
        }(iso)
      });
      if (listCopy) head.appendChild(listCopy);
    }
    day.appendChild(head);

    recurring.forEach(function (r) {
      day.appendChild(buildListItem(r, r.cssClass === "recurring" ? "tuesday" : "friday"));
    });
    dayEvents.forEach(function (ev) { day.appendChild(buildListItem(ev, "special")); });
    if (closure) {
      day.appendChild(buildListItem({
        time: "",
        title: "No meeting",
        description: closure.charAt(0) + closure.slice(1).toLowerCase() + " — the club is not meeting this day."
      }, "closed"));
    }

    list.appendChild(day);
    return true;
  }

  // How far past the end of the current month the list will look when that
  // month has no night left on it, and how many nights it shows once it does.
  var LIST_LOOKAHEAD_DAYS = 56;
  var LIST_ROLLOVER_NIGHTS = 6;

  /*
   * List view shows the shown month from today on: weekly meetings, special
   * events, tournaments and closures alike.
   *
   * The club only meets on Tuesdays and Fridays, so a month can end with
   * every remaining night already gone by - and then this view, which is what
   * a phone opens on, used to come up with nothing in it. Rather than show an
   * empty list, it carries on into the following weeks and says so.
   */
  function renderList() {
    var list = document.getElementById("calendarList");
    list.innerHTML = "";
    if (allFiltersOff()) return;

    var today = new Date();
    var todayISO = toISODate(today.getFullYear(), today.getMonth(), today.getDate());
    var monthStartISO = toISODate(state.viewYear, state.viewMonth, 1);
    var monthEndISO = toISODate(state.viewYear, state.viewMonth, new Date(state.viewYear, state.viewMonth + 1, 0).getDate());

    var shown = 0;
    for (var iso = monthStartISO > todayISO ? monthStartISO : todayISO; iso <= monthEndISO; iso = nextISODate(iso)) {
      if (appendListDay(list, iso, todayISO)) shown++;
    }

    // Days before today are skipped above, which is fine for older months
    // (they get the note below) but leaves the current month blank at its
    // end. Roll forward instead of showing nothing.
    var isCurrentMonth = monthStartISO <= todayISO && todayISO <= monthEndISO;
    if (!shown && isCurrentMonth) {
      var note = document.createElement("p");
      note.className = "muted-note";
      note.textContent = hasHiddenFilters()
        ? "No events match these filters in " + MONTH_NAMES[state.viewMonth] + " — here is what is coming up next:"
        : "Nothing left in " + MONTH_NAMES[state.viewMonth] + " — here is what is coming up next:";
      list.appendChild(note);

      for (var ahead = 0, day = nextISODate(monthEndISO); ahead < LIST_LOOKAHEAD_DAYS && shown < LIST_ROLLOVER_NIGHTS; ahead++, day = nextISODate(day)) {
        if (appendListDay(list, day, todayISO)) shown++;
      }

      if (!shown) list.removeChild(note);
    }

    if (!shown) {
      var p = document.createElement("p");
      p.className = "muted-note";
      if (hasHiddenFilters() && monthEndISO >= todayISO) {
        p.textContent = isCurrentMonth
          ? "No events match these filters in the next 8 weeks. Turn event types back on in the legend."
          : "No events match these filters this month. Turn event types back on in the legend.";
      } else {
        p.textContent = monthStartISO > todayISO
          ? "No upcoming events this month."
          : "This month has passed — use the arrows or Today to see upcoming events.";
      }
      list.appendChild(p);
    }
  }

  function buildListItem(ev, kind) {
    var item = buildEventItem(ev);
    item.classList.add("calendar-list-item", "calendar-list-" + kind);
    var marker = document.createElement("span");
    marker.className = "legend-dot legend-dot-" + kind;
    marker.setAttribute("aria-hidden", "true");
    item.insertBefore(marker, item.firstChild);
    return item;
  }

  // The day button that opened the modal, so focus can go back to it on close.
  var dayModalReturnFocus = null;
  var sheetGesture = null;
  var SHEET_BREAKPOINT = 640;

  function resetDayModalSheet() {
    var overlay = document.getElementById("dayModalOverlay");
    var box = overlay ? overlay.querySelector(".modal-box") : null;
    sheetGesture = null;
    if (overlay) overlay.classList.remove("is-sheet-snapping");
    if (box) {
      box.classList.remove("is-sheet-dragging", "is-sheet-snapping");
      box.style.transform = "";
    }
  }

  // On phones the day dialog is a panel that rises from the bottom of the
  // screen. Its grab handle can be dragged down: past the threshold the
  // dialog closes, and a shorter drag springs back into place. Reduced-motion
  // visitors keep the plain Close button, Escape and outside-click closes.
  function setupDayModalSheet() {
    var overlay = document.getElementById("dayModalOverlay");
    var box = overlay ? overlay.querySelector(".modal-box") : null;
    var handle = overlay ? overlay.querySelector(".modal-sheet-handle") : null;
    if (!overlay || !box || !handle) return;

    function canDrag() {
      if (!window.matchMedia("(max-width: " + SHEET_BREAKPOINT + "px)").matches) return false;
      return !prefersReducedMotion();
    }

    handle.addEventListener("touchstart", function (e) {
      if (!overlay.classList.contains("open") || !canDrag()) return;
      if (e.touches.length !== 1) return;
      sheetGesture = { startY: e.touches[0].clientY, lastDy: 0 };
      overlay.classList.remove("is-sheet-snapping");
      box.classList.remove("is-sheet-snapping");
      box.classList.add("is-sheet-dragging");
    }, { passive: true });

    handle.addEventListener("touchmove", function (e) {
      if (!sheetGesture || e.touches.length !== 1) return;
      var dy = e.touches[0].clientY - sheetGesture.startY;
      var shift = Math.min(Math.max(dy, 0), Math.max(window.innerHeight * 0.75, 200));
      sheetGesture.lastDy = shift;
      box.style.transform = "translateY(" + shift + "px)";
      e.preventDefault();
    }, { passive: false });

    function endSheetDrag(e, cancelled) {
      if (!sheetGesture) return;
      var g = sheetGesture;
      sheetGesture = null;
      if (!overlay.classList.contains("open")) {
        resetDayModalSheet();
        return;
      }
      var touch = e.changedTouches && e.changedTouches[0];
      var dy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
      box.classList.remove("is-sheet-dragging");
      var threshold = Math.min(140, window.innerHeight * 0.18);
      // A cancelled touch (for example, the browser took over the gesture)
      // springs the panel back instead of counting as a close.
      if (!cancelled && dy > threshold) {
        closeDayModal();
      } else {
        box.style.transform = "";
        box.classList.add("is-sheet-snapping");
        overlay.classList.add("is-sheet-snapping");
        window.setTimeout(function () {
          box.classList.remove("is-sheet-snapping");
          overlay.classList.remove("is-sheet-snapping");
        }, 320);
      }
    }

    handle.addEventListener("touchend", function (e) { endSheetDrag(e, false); }, { passive: true });
    handle.addEventListener("touchcancel", function (e) { endSheetDrag(e, true); }, { passive: true });
  }

  var modalIso = null;
  var copyDayLinkBtn = null;

  // Create the Copy link to this day button in the day dialog. It copies a
  // ?date= link; applyUrlState() opens that link on the same month with the
  // day's details already showing.
  function setupDayCopyButton() {
    var overlay = document.getElementById("dayModalOverlay");
    var box = overlay ? overlay.querySelector(".modal-box") : null;
    if (!box || !window.GCCCopy || !window.GCCCopy.copyLinkButton) return;
    var actions = document.createElement("div");
    actions.className = "day-modal-actions";
    copyDayLinkBtn = window.GCCCopy.copyLinkButton({
      id: "copyDayLinkBtn",
      className: "day-copy-link",
      label: "Copy link to this day",
      ariaLabel: "Copy link to this day",
      getUrl: function () {
        return modalIso ? window.location.origin + window.location.pathname + "?date=" + encodeURIComponent(modalIso) : "";
      }
    });
    if (!copyDayLinkBtn) return;
    actions.appendChild(copyDayLinkBtn);
    box.appendChild(actions);
  }

  function openDayModal(iso, dayOfWeek) {
    resetDayModalSheet();
    selectDay(iso);
    modalIso = iso;
    var overlay = document.getElementById("dayModalOverlay");
    var titleEl = document.getElementById("dayModalTitle");
    var listEl = document.getElementById("dayModalEvents");
    var dateObj = new Date(iso + "T00:00:00");

    titleEl.textContent = dateObj.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    if (copyDayLinkBtn) {
      if (copyDayLinkBtn._resetCopyLink) copyDayLinkBtn._resetCopyLink();
      copyDayLinkBtn.setAttribute("aria-label", "Copy link to this day: " + titleEl.textContent);
    }

    listEl.innerHTML = "";
    var recurring = visibleRecurringEventsForDate(iso, dayOfWeek);
    var dayEvents = visibleEventsForDate(iso);
    var closure = visibleClosureForDate(iso);
    recurring.forEach(function (r) { listEl.appendChild(buildEventItem(r)); });
    dayEvents.forEach(function (ev) { listEl.appendChild(buildEventItem(ev)); });

    if (closure) {
      var closedNote = document.createElement("p");
      closedNote.className = "muted-note";
      closedNote.textContent = closure + " — no meeting on this day.";
      listEl.appendChild(closedNote);
    } else if (!recurring.length && dayEvents.length === 0) {
      var p = document.createElement("p");
      p.className = "muted-note";
      p.textContent = hasHiddenFilters()
        ? "No events match your filters for this day."
        : "No events scheduled for this day.";
      listEl.appendChild(p);
    }

    // Return focus to the control that opened the dialog. A date link opens it
    // on page load with no focused control behind it, so fall back to the
    // selected day in the grid, or to Today when the grid is not on screen.
    dayModalReturnFocus = document.activeElement;
    if (!dayModalReturnFocus || dayModalReturnFocus === document.body) {
      var selectedDay = document.querySelector('#calendarGrid .calendar-day[data-iso="' + iso + '"]');
      dayModalReturnFocus = selectedDay && selectedDay.getClientRects().length
        ? selectedDay
        : document.getElementById("todayBtn");
    }

    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");

    // Move focus into the dialog, otherwise a keyboard visitor is still
    // "inside" the day button behind the overlay and cannot reach Close.
    var closeBtn = document.getElementById("modalCloseBtn");
    if (closeBtn) closeBtn.focus();
  }

  var COPY_ADDRESS_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="9" y="9" width="12" height="12" rx="2"/>' +
      '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>' +
    '</svg>';

  function mapsDirectionsUrl(location) {
    return "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(String(location || "").trim());
  }

  // A special event may give its venue as a location field or as a
  // "Location: ..." line in its description. Either way, the venue is shown
  // once in its own row with the Directions and Copy address buttons.
  function splitEventVenue(ev) {
    var lines = String((ev && ev.description) || "").replace(/\r\n?/g, "\n").split("\n");
    var location = ev && typeof ev.location === "string" ? ev.location.trim() : "";
    for (var i = 0; i < lines.length; i++) {
      var match = lines[i].match(/^[ \t]*Location:[ \t]*(.*)$/i);
      if (!match) continue;
      if (!location) location = match[1].trim();
      lines.splice(i, 1);
      // Removing a venue line from the middle can leave two blank lines.
      if (i > 0 && i < lines.length && !lines[i - 1].trim() && !lines[i].trim()) {
        lines.splice(i, 1);
      }
      break;
    }
    return {
      location: location,
      description: lines.join("\n").replace(/^\n+/, "")
    };
  }

  function buildVenueRow(location, title) {
    var loc = String(location || "").trim();
    if (!loc) return null;
    var row = document.createElement("div");
    row.className = "venue-row";
    var text = document.createElement("span");
    text.className = "venue-text";
    var pin = document.createElement("span");
    pin.setAttribute("aria-hidden", "true");
    pin.textContent = "\uD83D\uDCCD";
    var address = document.createElement("span");
    address.className = "venue-address";
    address.textContent = loc;
    text.appendChild(pin);
    text.appendChild(address);
    var actions = document.createElement("span");
    actions.className = "venue-actions";
    var directions = document.createElement("a");
    directions.className = "venue-link";
    directions.href = mapsDirectionsUrl(loc);
    directions.target = "_blank";
    directions.rel = "noopener noreferrer";
    directions.textContent = "Directions";
    actions.appendChild(directions);
    var copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn-copy-link venue-copy";
    copyBtn.setAttribute("data-copy", loc);
    copyBtn.setAttribute("aria-label", "Copy address for " + (title || "this event"));
    copyBtn.innerHTML = COPY_ADDRESS_ICON + '<span class="btn-copy-link-text">Copy address</span>';
    actions.appendChild(copyBtn);
    row.appendChild(text);
    row.appendChild(actions);
    return row;
  }

  // Every displayed event time names the club's time zone, even if an older
  // data entry leaves it out.
  function withTimeZone(timeText) {
    var text = String(timeText || "").trim();
    if (!text) return "";
    return /eastern time/i.test(text) ? text : text + " " + TIMEZONE_LABEL;
  }

  function buildEventItem(ev) {
    var wrap = document.createElement("div");
    wrap.className = "existing-event-item";
    var t = document.createElement("div");
    t.className = "ev-time";
    t.textContent = withTimeZone(ev.time);
    var title = document.createElement("div");
    title.className = "ev-title";
    title.textContent = ev.title;
    var venue = splitEventVenue(ev);
    wrap.appendChild(t);
    wrap.appendChild(title);
    var venueRow = buildVenueRow(venue.location, ev.title);
    if (venueRow) wrap.appendChild(venueRow);
    if (venue.description) {
      var desc = document.createElement("div");
      desc.className = "ev-desc";
      desc.textContent = venue.description;
      wrap.appendChild(desc);
    }
    return wrap;
  }

  // Every link and button currently visible inside the open day dialog, in
  // DOM order, for the Tab focus trap.
  function dayModalFocusable() {
    var overlay = document.getElementById("dayModalOverlay");
    if (!overlay) return [];
    return Array.prototype.slice.call(overlay.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function (el) {
      return el.getClientRects().length > 0;
    });
  }

  // Close the day dialog and put focus back on the day that was opened, so
  // keyboard users keep their place in the month instead of starting over at
  // the top. Only the dialog is touched here; callers handle the address.
  function hideDayModal() {
    var overlay = document.getElementById("dayModalOverlay");
    if (!overlay.classList.contains("open")) return false;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    resetDayModalSheet();

    if (dayModalReturnFocus && dayModalReturnFocus.isConnected) {
      dayModalReturnFocus.focus();
    }
    dayModalReturnFocus = null;
    return true;
  }

  function closeDayModal() {
    if (!hideDayModal()) return;
    if (state.linkedDateIso) {
      state.linkedDateIso = null;
      writeUrl("replace");
    }
  }

  function updateViewThumb() {
    if (!viewThumb || !viewToggle) return;
    var active = viewToggle.querySelector('.calendar-view-btn[aria-pressed="true"]');
    if (!active || !active.offsetWidth) {
      viewThumb.classList.remove("is-visible");
      return;
    }
    viewThumb.style.width = active.offsetWidth + "px";
    viewThumb.style.height = active.offsetHeight + "px";
    viewThumb.style.transform = "translate3d(" + active.offsetLeft + "px, " + active.offsetTop + "px, 0)";
    viewThumb.classList.add("is-visible");
  }

  function setupViewThumb() {
    viewToggle = document.querySelector(".calendar-view-toggle");
    if (!viewToggle) return;

    var monthBtn = document.getElementById("monthViewBtn");
    var listBtn = document.getElementById("listViewBtn");
    var isList = state.view === "list";
    if (monthBtn) monthBtn.setAttribute("aria-pressed", isList ? "false" : "true");
    if (listBtn) listBtn.setAttribute("aria-pressed", isList ? "true" : "false");

    viewToggle.classList.add("has-thumb");
    viewThumb = document.createElement("span");
    viewThumb.className = "calendar-view-thumb";
    viewThumb.setAttribute("aria-hidden", "true");
    viewToggle.insertBefore(viewThumb, viewToggle.firstChild);
    updateViewThumb();
    // Only glide after the first position is set, so the thumb does not slide
    // in from the corner on page load.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        viewThumb.classList.add("is-ready");
      });
    });
    window.addEventListener("resize", updateViewThumb);
    if (window.ResizeObserver) new ResizeObserver(updateViewThumb).observe(viewToggle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(updateViewThumb);
  }

  function syncLegendFiltersUI() {
    var buttons = document.querySelectorAll(".legend-filter[data-calendar-filter]");
    Array.prototype.forEach.call(buttons, function (btn) {
      var key = btn.getAttribute("data-calendar-filter");
      if (!Object.prototype.hasOwnProperty.call(state.filters, key)) return;
      btn.setAttribute("aria-pressed", state.filters[key] ? "true" : "false");
    });
  }

  function setupLegendFilters() {
    syncLegendFiltersUI();
    var buttons = document.querySelectorAll(".legend-filter[data-calendar-filter]");
    Array.prototype.forEach.call(buttons, function (btn) {
      var key = btn.getAttribute("data-calendar-filter");
      if (!Object.prototype.hasOwnProperty.call(state.filters, key)) return;
      btn.addEventListener("click", function () {
        state.filters[key] = !state.filters[key];
        state.linkedDateIso = null;
        syncLegendFiltersUI();
        render();
        writeUrl("push");
      });
    });
  }

  function animateMonth(kind) {
    if (!kind) return;
    if (prefersReducedMotion()) return;
    var grid = document.getElementById("calendarGrid");
    var list = document.getElementById("calendarList");
    var target = grid && !grid.hidden ? grid : (list && !list.hidden ? list : null);
    if (!target) return;

    var classes = ["calendar-slide-next", "calendar-slide-prev", "calendar-slide-fade"];
    classes.forEach(function (cls) { target.classList.remove(cls); });
    if (target._monthSlideEnd) {
      target.removeEventListener("animationend", target._monthSlideEnd);
      target._monthSlideEnd = null;
    }

    var cls = kind === "next" ? "calendar-slide-next" : kind === "prev" ? "calendar-slide-prev" : "calendar-slide-fade";
    // Restart the animation when a second move happens before the first ends.
    void target.offsetWidth;
    target.classList.add(cls);
    target._monthSlideEnd = function () {
      target.classList.remove(cls);
      target.removeEventListener("animationend", target._monthSlideEnd);
      target._monthSlideEnd = null;
    };
    target.addEventListener("animationend", target._monthSlideEnd);
  }

  function shiftMonth(delta) {
    state.selectedIso = null;
    state.linkedDateIso = null;
    state.viewMonth += delta;
    if (state.viewMonth < 0) { state.viewMonth = 11; state.viewYear--; }
    else if (state.viewMonth > 11) { state.viewMonth = 0; state.viewYear++; }
    render();
    animateMonth(delta > 0 ? "next" : "prev");
    writeUrl("push");
  }

  function jumpToMonth(year, month) {
    if (year === state.viewYear && month === state.viewMonth) {
      syncMonthPicker();
      return;
    }
    var oldIndex = state.viewYear * 12 + state.viewMonth;
    var newIndex = year * 12 + month;
    state.viewYear = year;
    state.viewMonth = month;
    state.gridFocusIso = null;
    state.selectedIso = null;
    state.linkedDateIso = null;
    render();
    animateMonth(newIndex > oldIndex ? "next" : "prev");
    writeUrl("push");
  }

  function goToToday() {
    var now = new Date();
    state.selectedIso = null;
    state.linkedDateIso = null;
    state.viewYear = now.getFullYear();
    state.viewMonth = now.getMonth();
    render();
    animateMonth("fade");
    writeUrl("push");
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    if (target.isContentEditable) return true;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function setupSwipe() {
    var surfaces = [document.getElementById("calendarGrid"), document.getElementById("calendarList")];
    surfaces.forEach(function (surface) {
      if (!surface) return;
      var startX = null;
      var startY = null;

      surface.addEventListener("touchstart", function (e) {
        if (e.touches.length !== 1) { startX = null; return; }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }, { passive: true });

      surface.addEventListener("touchend", function (e) {
        if (startX === null) return;
        var touch = e.changedTouches && e.changedTouches[0];
        var dx = touch ? touch.clientX - startX : 0;
        var dy = touch ? touch.clientY - startY : 0;
        startX = null;
        startY = null;

        if (document.getElementById("dayModalOverlay").classList.contains("open")) return;
        if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy) * 1.2) return;
        shiftMonth(dx < 0 ? 1 : -1);
      }, { passive: true });

      surface.addEventListener("touchcancel", function () {
        startX = null;
        startY = null;
      }, { passive: true });
    });
  }

  /* ------------------------------------------------------------ page address */

  // The open month, Month / List view and legend filters live in the page
  // address, e.g. /events-calendar?month=2027-01&view=list&show=tournaments,
  // so a copied link opens the same view and Back/Forward restore it.
  // A search result or shared link such as /events-calendar?date=2026-12-22
  // still opens the calendar in month view on that month with the day's
  // details showing. Closing that dialog removes the one-off date from the
  // address but keeps the month, view and filters. Missing or impossible
  // values are ignored.

  function monthKey(year, month) {
    return year + "-" + pad(month + 1);
  }

  function parseMonthKey(raw) {
    if (typeof raw !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return null;
    var year = Number(raw.slice(0, 4));
    var month = Number(raw.slice(5, 7)) - 1;
    if (year < 1000) return null;
    var date = new Date(year, month, 1);
    if (date.getFullYear() !== year || date.getMonth() !== month) return null;
    return { year: year, month: month };
  }

  function parseDateKey(raw) {
    if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    var parts = raw.split("-").map(Number);
    if (parts[0] < 1000) return null;
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) {
      return null;
    }
    return raw;
  }

  function filterSet(value) {
    var filters = {};
    FILTER_KEYS.forEach(function (key) { filters[key] = value; });
    return filters;
  }

  function allFiltersOn() {
    return filterSet(true);
  }

  function parseShowParam(raw) {
    if (raw === null) return null;
    var tokens = String(raw).split(",").map(function (token) {
      return token.trim().toLowerCase();
    }).filter(Boolean);
    if (!tokens.length) return null;
    if (tokens.length === 1 && tokens[0] === "none") return filterSet(false);
    if (tokens.indexOf("none") !== -1) return null;
    if (tokens.indexOf("all") !== -1) return tokens.length === 1 ? allFiltersOn() : null;
    var filters = filterSet(false);
    for (var i = 0; i < tokens.length; i++) {
      var key = URL_FILTER_KEYS[tokens[i]];
      if (!key) return null;
      filters[key] = true;
    }
    return filters;
  }

  function showValue() {
    var visible = FILTER_KEYS.filter(function (key) { return state.filters[key]; });
    if (visible.length === FILTER_KEYS.length) return "";
    if (!visible.length) return "none";
    return visible.map(function (key) { return FILTER_URL_NAMES[key]; }).join(",");
  }

  function readUrlState() {
    var params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch (e) {
      return { month: null, view: null, filters: null, date: null };
    }
    var viewRaw = params.get("view");
    return {
      month: parseMonthKey(params.get("month")),
      view: viewRaw === "month" || viewRaw === "list" ? viewRaw : null,
      filters: parseShowParam(params.get("show")),
      date: parseDateKey(params.get("date"))
    };
  }

  function applyUrlState() {
    var next = readUrlState();
    if (next.date) {
      var date = parseISODate(next.date);
      state.viewYear = date.getFullYear();
      state.viewMonth = date.getMonth();
      state.view = "month";
    } else if (next.month) {
      state.viewYear = next.month.year;
      state.viewMonth = next.month.month;
      state.view = next.view || initialView();
    } else {
      var today = new Date();
      state.viewYear = today.getFullYear();
      state.viewMonth = today.getMonth();
      state.view = next.view || initialView();
    }
    state.filters = next.filters || allFiltersOn();
    state.gridFocusIso = next.date || null;
    state.selectedIso = null;
    state.linkedDateIso = next.date;
    syncLegendFiltersUI();
    return next;
  }

  function stateQuery(includeDate) {
    var params = new URLSearchParams(window.location.search);
    ["date", "month", "view", "show"].forEach(function (key) { params.delete(key); });
    params.set("month", monthKey(state.viewYear, state.viewMonth));
    params.set("view", state.view);
    var show = showValue();
    if (show) params.set("show", show);
    if (includeDate && state.linkedDateIso) params.set("date", state.linkedDateIso);
    var query = params.toString();
    if (show) {
      // Keep the filter list readable in the address: show=tuesday,friday,closures
      query = query.replace("show=" + encodeURIComponent(show), "show=" + show);
    }
    return query;
  }

  function stateUrl(includeDate) {
    var query = stateQuery(includeDate);
    return window.location.pathname + (query ? "?" + query : "") + window.location.hash;
  }

  function copyViewUrl() {
    var query = stateQuery(false);
    return window.location.origin + window.location.pathname + (query ? "?" + query : "");
  }

  function writeUrl(mode, includeDate) {
    var next = stateUrl(includeDate);
    var current = window.location.pathname + window.location.search + window.location.hash;
    if (next === current) return;
    if (mode === "push" && window.history && window.history.pushState) {
      window.history.pushState({ calendarState: true }, "", next);
    } else if (window.history && window.history.replaceState) {
      window.history.replaceState({ calendarState: true }, "", next);
    }
  }

  function syncMonthPicker() {
    var picker = document.getElementById("calendarMonthPicker");
    if (picker) picker.value = monthKey(state.viewYear, state.viewMonth);
  }

  function setupMonthPicker() {
    var picker = document.getElementById("calendarMonthPicker");
    if (!picker) return;
    if (picker.type !== "month") {
      picker.setAttribute("placeholder", "YYYY-MM");
      picker.setAttribute("pattern", "[0-9]{4}-[0-9]{2}");
      picker.setAttribute("title", "Type a month as YYYY-MM, for example 2027-01");
    }
    function goToPickedMonth() {
      var next = parseMonthKey(picker.value);
      if (!next) {
        syncMonthPicker();
        return;
      }
      jumpToMonth(next.year, next.month);
    }
    picker.addEventListener("change", goToPickedMonth);
    picker.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      goToPickedMonth();
    });
    syncMonthPicker();
  }

  function setupViewCopyButton() {
    var tools = document.getElementById("calendarTools");
    if (!tools || !window.GCCCopy || !window.GCCCopy.copyLinkButton) return;
    var btn = window.GCCCopy.copyLinkButton({
      id: "copyViewLinkBtn",
      className: "calendar-copy-view",
      label: "Copy link to this view",
      ariaLabel: "Copy link to this view",
      getUrl: copyViewUrl
    });
    if (btn) tools.appendChild(btn);
  }

  function init() {
    // Apply the address before setting up the controls so a shared link starts
    // on the right month, view and filters with no flash of the saved default.
    applyUrlState();
    setupViewThumb();
    setupLegendFilters();
    setupSwipe();
    setupDayModalSheet();
    setupDayCopyButton();
    setupMonthPicker();
    setupViewCopyButton();
    document.getElementById("prevMonthBtn").addEventListener("click", function () { shiftMonth(-1); });
    document.getElementById("nextMonthBtn").addEventListener("click", function () { shiftMonth(1); });
    document.getElementById("todayBtn").addEventListener("click", goToToday);
    document.getElementById("monthViewBtn").addEventListener("click", function () { setView("month"); });
    document.getElementById("listViewBtn").addEventListener("click", function () { setView("list"); });

    // Clear saved settings in the footer removes gcc-calendar-view. Go back to
    // the default view (list on small screens, month on wide screens) at once.
    window.addEventListener("gcc:settingscleared", function () {
      state.view = initialView();
      render();
      writeUrl("replace");
    });

    // Arrow keys move between days, Home/End jump to the ends of the week,
    // and Page Up / Page Down move a month while keeping the day number.
    // Tab moves out of the grid instead of stepping through thirty buttons.
    document.getElementById("calendarGrid").addEventListener("keydown", function (e) {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].indexOf(e.key) === -1) return;

      var btn = e.target;
      if (!btn || !btn.parentNode || btn.parentNode.getAttribute("role") !== "gridcell") return;

      var cell = btn.parentNode;
      var rowEl = cell.parentNode;
      var rows = Array.prototype.slice.call(this.querySelectorAll(".calendar-row")).slice(1);
      var rowIndex = rows.indexOf(rowEl);
      var col = Array.prototype.indexOf.call(rowEl.children, cell);
      if (rowIndex === -1) return;

      e.preventDefault();

      if (e.key === "PageUp" || e.key === "PageDown") {
        if (!btn.dataset.iso) return;
        var dayNumber = parseISODate(btn.dataset.iso).getDate();
        var moved = new Date(state.viewYear, state.viewMonth + (e.key === "PageUp" ? -1 : 1), 1);
        state.viewYear = moved.getFullYear();
        state.viewMonth = moved.getMonth();
        state.selectedIso = null;
        state.linkedDateIso = null;
        var lastDay = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
        var focusIso = toISODate(state.viewYear, state.viewMonth, Math.min(dayNumber, lastDay));
        state.gridFocusIso = focusIso;
        render();
        animateMonth(e.key === "PageUp" ? "prev" : "next");
        writeUrl("push");
        var nextBtn = document.querySelector('#calendarGrid .calendar-day[data-iso="' + focusIso + '"]');
        if (nextBtn) focusGridDay(nextBtn);
        return;
      }

      var target = null;

      if (e.key === "Home" || e.key === "End") {
        var cells = Array.prototype.slice.call(rowEl.children);
        if (e.key === "End") cells.reverse();
        for (var i = 0; i < cells.length; i++) {
          var found = cells[i].querySelector(".calendar-day");
          if (found) { target = found; break; }
        }
      } else {
        var nextRow = rowIndex + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0);
        var nextCol = col + (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0);
        var rowNode = rows[nextRow];
        var cellNode = rowNode && rowNode.children[nextCol];
        target = cellNode ? cellNode.querySelector(".calendar-day") : null;
      }

      if (target) focusGridDay(target);
    });
    document.getElementById("modalCloseBtn").addEventListener("click", closeDayModal);
    document.getElementById("dayModalOverlay").addEventListener("click", function (e) {
      if (e.target === this) closeDayModal();
    });

    // Escape closes the day dialog and Tab stays inside it, cycling through
    // every control in the dialog (Close, venue actions, Copy link) so focus
    // cannot wander behind the overlay.
    document.addEventListener("keydown", function (e) {
      if (!document.getElementById("dayModalOverlay").classList.contains("open")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeDayModal();
      } else if (e.key === "Tab") {
        e.preventDefault();
        var focusable = dayModalFocusable();
        if (!focusable.length) return;
        var index = focusable.indexOf(document.activeElement);
        var nextIndex = index === -1 ? 0 : (index + (e.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
        focusable[nextIndex].focus();
      }
    });

    // Calendar shortcuts: T returns to today, M shows the month grid and L
    // shows the list. They are ignored while typing or while a dialog or the
    // shortcut palette is open.
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (document.getElementById("dayModalOverlay").classList.contains("open")) return;
      if (document.body.classList.contains("shortcut-open")) return;
      if (document.querySelector(".shortcut-overlay:not([hidden])")) return;

      var key = e.key ? e.key.toLowerCase() : "";
      if (key === "t") {
        e.preventDefault();
        goToToday();
      } else if (key === "m") {
        e.preventDefault();
        setView("month");
      } else if (key === "l") {
        e.preventDefault();
        setView("list");
      }
    });

    // Back/Forward between calendar views restores the matching month, view,
    // filters and controls without adding another history entry.
    window.addEventListener("popstate", function () {
      hideDayModal();
      var next = applyUrlState();
      render();
      if (next.date) openDayModal(next.date, parseISODate(next.date).getDay());
    });

    Promise.all([fetchTournaments(), fetchPublishedEvents(), fetchClosures(), fetchMeetings()]).then(function (results) {
      var tournaments = tournamentsAsEvents(results[0]);
      var specials = results[1] || [];

      // A tournament that still appears in events.json must not be drawn
      // twice; the tournament file wins.
      var seen = {};
      tournaments.forEach(function (ev) { seen[ev.date + "|" + ev.title] = true; });

      state.publishedEvents = tournaments.concat(specials.filter(function (ev) {
        return ev && !seen[ev.date + "|" + ev.title];
      }));
      state.closures = results[2];
      state.meetings = results[3] || [];
      render();
      if (state.linkedDateIso) openDayModal(state.linkedDateIso, parseISODate(state.linkedDateIso).getDay());
      writeUrl("replace", true);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    try {
      init();
    } catch (err) {
      console.error("calendar.js failed to initialize:", err);
    }
  });
})();
