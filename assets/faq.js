(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var list = document.getElementById("faqList") || document.querySelector(".faq-list");
    var questions = Array.prototype.slice.call(document.querySelectorAll(".faq-question"));
    var toggleAll = null;

    function itemFor(btn) {
      return btn.closest ? btn.closest(".faq-item") : null;
    }

    function setOpen(btn, open) {
      var item = itemFor(btn);
      if (!item) return;
      item.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    }

    function allOpen() {
      return questions.length > 0 && questions.every(function (btn) {
        return btn.getAttribute("aria-expanded") === "true";
      });
    }

    function updateToggleAll() {
      if (!toggleAll) return;
      toggleAll.textContent = allOpen() ? "Collapse all answers" : "Expand all answers";
    }

    if (list && !document.querySelector(".faq-controls")) {
      var controls = document.createElement("div");
      controls.className = "faq-controls";
      toggleAll = document.createElement("button");
      toggleAll.type = "button";
      toggleAll.className = "faq-toggle-all";
      toggleAll.textContent = "Expand all answers";
      controls.appendChild(toggleAll);
      list.parentNode.insertBefore(controls, list);
      toggleAll.addEventListener("click", function () {
        var open = !allOpen();
        questions.forEach(function (btn) { setOpen(btn, open); });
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

      setOpen(btn, true);
      updateToggleAll();
      window.requestAnimationFrame(function () {
        var heading = item.querySelector(".faq-heading");
        if (heading) heading.scrollIntoView({ block: "start" });
      });
    }

    updateToggleAll();
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
  });
})();
