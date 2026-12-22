(function () {
  "use strict";

  // Saved checklist at the top of the Your First Tournament guide.
  //
  // The checklist is built by this script, not written into tournaments.html,
  // so the protected first-timer guide wording stays unchanged. The steps
  // repeat facts already in the guide and the tournament registration text.
  // Ticks stay in the visitor's browser (localStorage) until Reset checklist or
  // Clear saved settings in the footer is used. If browser storage is blocked,
  // ticks still work for this visit. Nothing is sent anywhere.

  var STORAGE_KEY = "gcc-first-tournament-checklist";
  var ITEMS = [
    { id: "visit", text: "Visit the Goderich Chess Club on a club night." },
    { id: "cfc", text: "Get a CFC membership ID number." },
    { id: "register", text: "Register for your first tournament." },
    { id: "pay", text: "Pay the entry fee." },
    { id: "rules", text: "Read the rules below before you play." }
  ];

  var checked = {};
  var refresh = null;

  function readSaved() {
    var result = {};
    var raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return result;
    }
    if (!raw) return result;
    try {
      var parsed = JSON.parse(raw);
      if (Object.prototype.toString.call(parsed) === "[object Array]") {
        for (var i = 0; i < ITEMS.length; i++) {
          if (parsed.indexOf(ITEMS[i].id) !== -1) result[ITEMS[i].id] = true;
        }
      }
    } catch (e) { /* ignore damaged data */ }
    return result;
  }

  function writeSaved() {
    var list = [];
    for (var i = 0; i < ITEMS.length; i++) {
      if (checked[ITEMS[i].id]) list.push(ITEMS[i].id);
    }
    try {
      if (list.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) { /* storage unavailable: this visit keeps the ticks */ }
  }

  function build(panel) {
    if (!panel || panel.querySelector(".first-checklist")) return;

    var section = document.createElement("section");
    section.className = "first-checklist";
    section.setAttribute("aria-labelledby", "firstChecklistTitle");

    var head = document.createElement("div");
    head.className = "first-checklist-head";

    var intro = document.createElement("div");
    intro.className = "first-checklist-intro";

    var title = document.createElement("h2");
    title.className = "first-checklist-title";
    title.id = "firstChecklistTitle";
    title.textContent = "Your First Tournament Checklist";

    var note = document.createElement("p");
    note.className = "first-checklist-note";
    note.textContent = "Tick each step as you finish it. Your ticks stay in this browser until you reset them.";

    intro.appendChild(title);
    intro.appendChild(note);

    var count = document.createElement("p");
    count.className = "first-checklist-count";
    count.setAttribute("role", "status");
    count.setAttribute("aria-live", "polite");
    count.setAttribute("aria-atomic", "true");
    count.setAttribute("data-read-along-skip", "");

    head.appendChild(intro);
    head.appendChild(count);

    var list = document.createElement("ul");
    list.className = "first-checklist-list";

    var inputs = [];
    ITEMS.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "first-checklist-item";

      var label = document.createElement("label");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.className = "first-checklist-box";
      input.id = "firstChecklist-" + item.id;
      input.setAttribute("data-step", item.id);

      var text = document.createElement("span");
      text.className = "first-checklist-text";
      text.textContent = item.text;

      label.appendChild(input);
      label.appendChild(text);
      li.appendChild(label);
      list.appendChild(li);
      inputs.push(input);
    });

    var reset = document.createElement("button");
    reset.type = "button";
    reset.className = "first-checklist-reset";
    reset.textContent = "Reset checklist";
    reset.setAttribute("data-read-along-skip", "");

    section.appendChild(head);
    section.appendChild(list);
    section.appendChild(reset);

    refresh = function () {
      var done = 0;
      inputs.forEach(function (input) {
        var id = input.getAttribute("data-step");
        var isChecked = !!checked[id];
        input.checked = isChecked;
        if (isChecked) done += 1;
      });
      count.textContent = done + " of " + ITEMS.length + " steps done";
    };

    inputs.forEach(function (input) {
      input.addEventListener("change", function () {
        var id = input.getAttribute("data-step");
        if (input.checked) checked[id] = true;
        else delete checked[id];
        writeSaved();
        refresh();
      });
    });

    reset.addEventListener("click", function () {
      checked = {};
      writeSaved();
      refresh();
    });

    var slot = panel.querySelector(".read-along-row");
    if (slot && slot.parentNode === panel) panel.insertBefore(section, slot.nextSibling);
    else panel.insertBefore(section, panel.firstChild);

    refresh();
  }

  function init() {
    var panel = document.getElementById("firstTournament");
    if (!panel) return;
    checked = readSaved();
    build(panel);
  }

  window.addEventListener("gcc:settingscleared", function () {
    checked = {};
    if (refresh) refresh();
  });

  window.addEventListener("storage", function (event) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    checked = readSaved();
    if (refresh) refresh();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
