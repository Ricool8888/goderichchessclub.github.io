(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var list = document.getElementById("faqList") || document.querySelector(".faq-list");
    var questions = Array.prototype.slice.call(document.querySelectorAll(".faq-question"));
    var toggleAll = null;
    var searchInput = null;
    var clearButton = null;
    var resultCount = null;
    var emptyMessage = null;

    function itemFor(btn) {
      return btn.closest ? btn.closest(".faq-item") : null;
    }

    function setOpen(btn, open) {
      var item = itemFor(btn);
      if (!item) return;
      item.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    }

    function visibleQuestions() {
      return questions.filter(function (btn) {
        var item = itemFor(btn);
        return !!item && !item.hidden;
      });
    }

    function allOpen() {
      var shown = visibleQuestions();
      return shown.length > 0 && shown.every(function (btn) {
        return btn.getAttribute("aria-expanded") === "true";
      });
    }

    function updateToggleAll() {
      if (!toggleAll) return;
      var shown = visibleQuestions();
      toggleAll.disabled = shown.length === 0;
      toggleAll.textContent = shown.length > 0 && allOpen() ? "Collapse all answers" : "Expand all answers";
    }

    function itemHaystack(item) {
      return (item.textContent || "").toLowerCase().replace(/\s+/g, " ");
    }

    function applySearch() {
      var query = searchInput ? searchInput.value.trim().toLowerCase() : "";
      var shown = 0;

      questions.forEach(function (btn) {
        var item = itemFor(btn);
        if (!item) return;
        var show = !query || itemHaystack(item).indexOf(query) !== -1;
        item.hidden = !show;
        if (show) shown += 1;
      });

      if (emptyMessage) emptyMessage.hidden = !(query && shown === 0);
      if (clearButton) clearButton.hidden = !query;
      if (resultCount) {
        if (query) {
          resultCount.textContent = shown === 1 ? "1 matching question" : shown + " matching questions";
        } else {
          resultCount.textContent = questions.length + (questions.length === 1 ? " question" : " questions");
        }
      }
      updateToggleAll();
    }

    function clearSearch() {
      if (!searchInput) return;
      searchInput.value = "";
      applySearch();
    }

    if (list && !document.querySelector(".faq-tools")) {
      var tools = document.createElement("div");
      tools.className = "faq-tools";

      var searchWrap = document.createElement("div");
      searchWrap.className = "faq-search-wrap";

      var label = document.createElement("label");
      label.className = "sr-only";
      label.htmlFor = "faqSearchInput";
      label.textContent = "Search questions";

      searchInput = document.createElement("input");
      searchInput.type = "search";
      searchInput.id = "faqSearchInput";
      searchInput.className = "faq-search-input";
      searchInput.placeholder = "Search questions";
      searchInput.autocomplete = "off";
      searchInput.setAttribute("aria-controls", "faqList");

      clearButton = document.createElement("button");
      clearButton.type = "button";
      clearButton.className = "faq-search-clear";
      clearButton.textContent = "Clear";
      clearButton.hidden = true;

      searchWrap.appendChild(label);
      searchWrap.appendChild(searchInput);
      searchWrap.appendChild(clearButton);

      resultCount = document.createElement("p");
      resultCount.id = "faqResultCount";
      resultCount.className = "faq-result-count";
      resultCount.setAttribute("role", "status");
      resultCount.setAttribute("aria-live", "polite");
      resultCount.setAttribute("aria-atomic", "true");

      var controls = document.createElement("div");
      controls.className = "faq-controls";
      toggleAll = document.createElement("button");
      toggleAll.type = "button";
      toggleAll.className = "faq-toggle-all";
      toggleAll.textContent = "Expand all answers";
      controls.appendChild(toggleAll);

      tools.appendChild(searchWrap);
      tools.appendChild(resultCount);
      tools.appendChild(controls);
      list.parentNode.insertBefore(tools, list);

      emptyMessage = document.createElement("p");
      emptyMessage.className = "faq-empty muted-note";
      emptyMessage.textContent = "No questions match your search.";
      emptyMessage.hidden = true;
      list.parentNode.insertBefore(emptyMessage, list.nextSibling);

      searchInput.addEventListener("input", applySearch);
      clearButton.addEventListener("click", function () {
        clearSearch();
        searchInput.focus();
      });

      toggleAll.addEventListener("click", function () {
        var open = !allOpen();
        visibleQuestions().forEach(function (btn) { setOpen(btn, open); });
        updateToggleAll();
      });
    }

    questions.forEach(function (btn) {
      var item = itemFor(btn);
      setOpen(btn, !!(item && item.classList.contains("open")));

      btn.addEventListener("click", function () {
        var wasOpen = !!(item && item.classList.contains("open"));
        setOpen(btn, !wasOpen);
        updateToggleAll();
      });

      // Add a small direct-link icon next to each question. It is created here
      // rather than in faq.html so the protected question and answer text stays
      // exactly as written.
      if (item && btn.id && !btn.classList.contains("no-permalink")) {
        var heading = item.querySelector(".faq-heading");
        if (heading && !heading.querySelector(".faq-permalink")) {
          var link = document.createElement("a");
          link.className = "faq-permalink";
          link.href = "#" + btn.id;
          link.setAttribute("aria-label", "Direct link to this question");
          link.title = "Direct link to this question";
          link.innerHTML =
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>' +
              '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>' +
            '</svg>';
          link.addEventListener("click", function () {
            setOpen(btn, true);
            updateToggleAll();
          });
          heading.appendChild(link);
        }
      }
    });

    function openFromHash() {
      var match = /^#(faq-q-[A-Za-z0-9_-]+)$/.exec(window.location.hash);
      if (!match) return;
      var btn = document.getElementById(match[1]);
      if (!btn || !btn.classList.contains("faq-question")) return;
      var item = itemFor(btn);
      if (!item) return;

      // A shared link to a question should show that question even when a
      // search is hiding it.
      if (item.hidden) clearSearch();

      setOpen(btn, true);
      updateToggleAll();
      window.requestAnimationFrame(function () {
        var heading = item.querySelector(".faq-heading");
        if (heading) heading.scrollIntoView({ block: "start" });
      });
    }

    applySearch();
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
  });
})();
