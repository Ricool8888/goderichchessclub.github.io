(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var list = document.getElementById("faqList") || document.querySelector(".faq-list");
    var questions = Array.prototype.slice.call(document.querySelectorAll(".faq-question"));
    var toggleAll = null;
    var searchInput = null;
    var liveSearch = null;
    var resultCount = null;
    var emptyMessage = null;
    var searchUrlTimer = 0;

    function itemFor(btn) {
      return btn.closest ? btn.closest(".faq-item") : null;
    }

    function cleanText(text) {
      return String(text || "").replace(/\s+/g, " ").trim();
    }

    function normalize(text) {
      return cleanText(text).toLowerCase();
    }

    function escapeRegex(text) {
      return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function answerInnerFor(item) {
      return item ? item.querySelector(".faq-answer-inner") : null;
    }

    // The original wording is read once, before any highlighting or snippets
    // touch the DOM, so filtering always compares the protected page text.
    function initSearchData(btn, item) {
      var clone = btn.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll(".faq-icon"), function (icon) {
        icon.parentNode.removeChild(icon);
      });
      var answerInner = answerInnerFor(item);
      var answerText = cleanText(answerInner ? answerInner.textContent : "");
      var questionText = cleanText(clone.textContent);
      btn._faqSearch = {
        question: normalize(questionText),
        questionText: questionText,
        answer: normalize(answerText),
        answerText: answerText
      };
    }

    function answerToolsFor(answerInner) {
      if (!answerInner) return null;
      var tools = answerInner.querySelector(".faq-answer-tools");
      if (!tools) {
        tools = document.createElement("div");
        tools.className = "faq-answer-tools";
        answerInner.appendChild(tools);
      }
      // Keep the Listen and Copy link controls out of the read-along text.
      if (!tools.hasAttribute("data-read-along-skip")) tools.setAttribute("data-read-along-skip", "");
      return tools;
    }

    // Add a Listen button below each answer. It is created here rather than in
    // faq.html so the protected question and answer wording stays unchanged.
    // The button reads the question and answer with the browser's voice.
    function buildReadAloud(btn, item) {
      if (!item || !window.GCCReadAloud || !window.GCCReadAloud.supported) return;
      var answerInner = answerInnerFor(item);
      var questionText = (btn._faqSearch && btn._faqSearch.questionText) || "";
      var controller = window.GCCReadAloud.create({
        className: "faq-listen-btn",
        listenLabel: questionText ? "Listen to the answer: " + questionText : "Listen to this answer",
        stopLabel: questionText ? "Stop reading the answer: " + questionText : "Stop reading this answer",
        getText: function () {
          var data = btn._faqSearch || {};
          return window.GCCReadAloud.joinSentence(data.questionText || "", data.answerText || "");
        },
        getTextMap: function () {
          if (typeof window.GCCReadAloud.mapDom !== "function" || typeof window.GCCReadAloud.joinMaps !== "function") return null;
          var question = questionTextContainer(btn);
          var answer = answerInnerFor(item);
          return window.GCCReadAloud.joinMaps(
            window.GCCReadAloud.mapDom(question ? [question] : []),
            window.GCCReadAloud.mapDom(answer ? [answer] : [])
          );
        }
      });
      if (!controller) return;
      var tools = answerToolsFor(answerInner);
      if (!tools) return;
      tools.appendChild(controller.controls);
      btn._faqReadController = controller;
    }

    // Add a Copy link button below each answer. It copies a direct link to the
    // question; opening that link expands the answer (see openFromHash). It is
    // created here so the protected wording in faq.html stays unchanged, and
    // it is added even when the browser has no speech feature.
    function buildCopyLink(btn, item) {
      if (!item || !btn.id || btn.classList.contains("no-permalink")) return;
      var tools = answerToolsFor(answerInnerFor(item));
      if (!tools || tools.querySelector(".faq-copy-link")) return;
      if (!window.GCCCopy || !window.GCCCopy.copyLinkButton) return;
      var questionText = (btn._faqSearch && btn._faqSearch.questionText) || "";
      var linkBtn = window.GCCCopy.copyLinkButton({
        className: "faq-copy-link",
        label: "Copy link",
        ariaLabel: questionText ? "Copy link to this answer: " + questionText : "Copy link to this answer",
        getUrl: function () {
          return window.location.origin + window.location.pathname + "#" + btn.id;
        }
      });
      if (linkBtn) tools.appendChild(linkBtn);
    }

    function setOpen(btn, open) {
      var item = itemFor(btn);
      if (!item) return;
      if (!open && btn._faqReadController) btn._faqReadController.stop();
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

    function unwrapHighlights(item) {
      if (!item) return;
      Array.prototype.forEach.call(item.querySelectorAll("mark.faq-mark"), function (mark) {
        var parent = mark.parentNode;
        if (!parent) return;
        parent.replaceChild(document.createTextNode(mark.textContent || ""), mark);
        parent.normalize();
      });
    }

    function clearSnippet(item) {
      if (!item || !item._faqSnippet) return;
      item._faqSnippet.hidden = true;
      item._faqSnippet.textContent = "";
    }

    function clearSearchDecorations(item) {
      if (!item) return;
      unwrapHighlights(item);
      clearSnippet(item);
    }

    function shouldSkipNode(node, root) {
      var parent = node.parentNode;
      if (!parent || !parent.closest) return true;
      if (parent.closest("script, style, .faq-icon, [data-read-along-skip], .faq-answer-tools, select, option, input, textarea")) return true;
      var button = parent.closest("button");
      return !!(button && button !== root && !button.contains(root));
    }

    // The question button is a flex row (question text + plus icon), so marks
    // placed straight inside it would become separate flex items and spread
    // out. Wrap the text in one inline span first; the wording and listeners
    // on the button stay the same.
    function questionTextContainer(btn) {
      var span = btn.querySelector(".faq-question-text");
      if (span) return span;
      span = document.createElement("span");
      span.className = "faq-question-text";
      Array.prototype.slice.call(btn.childNodes).forEach(function (node) {
        if (node.nodeType === 1 && node.classList && node.classList.contains("faq-icon")) return;
        span.appendChild(node);
      });
      btn.insertBefore(span, btn.firstChild);
      return span;
    }

    // Wrap matches in existing text nodes. No element is replaced, so links
    // and buttons inside answers keep the listeners they already have.
    function highlightTextNodes(root, regex) {
      if (!root) return;
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (shouldSkipNode(node, root)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);

      nodes.forEach(function (node) {
        var text = node.nodeValue;
        regex.lastIndex = 0;
        if (!regex.test(text)) return;
        regex.lastIndex = 0;
        var fragment = document.createDocumentFragment();
        var last = 0;
        var match;
        while ((match = regex.exec(text)) !== null) {
          if (match.index > last) fragment.appendChild(document.createTextNode(text.slice(last, match.index)));
          var mark = document.createElement("mark");
          mark.className = "faq-mark";
          mark.textContent = match[0];
          fragment.appendChild(mark);
          last = match.index + match[0].length;
          if (match[0].length === 0) regex.lastIndex += 1;
        }
        if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
        if (node.parentNode) node.parentNode.replaceChild(fragment, node);
      });
    }

    function appendMarkedText(root, text, regex) {
      regex.lastIndex = 0;
      var last = 0;
      var match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > last) root.appendChild(document.createTextNode(text.slice(last, match.index)));
        var mark = document.createElement("mark");
        mark.className = "faq-mark";
        mark.textContent = match[0];
        root.appendChild(mark);
        last = match.index + match[0].length;
        if (match[0].length === 0) regex.lastIndex += 1;
      }
      if (last < text.length) root.appendChild(document.createTextNode(text.slice(last)));
    }

    function showSnippet(item, answer, tokens, regex) {
      if (!answer) return;
      var answerLower = normalize(answer);
      var index = answerLower.indexOf(tokens.join(" "));
      var length = tokens.join(" ").length;
      if (index === -1) {
        // The match may be on one word of a multi-word search; centre the
        // snippet on the earliest matching word instead.
        tokens.forEach(function (token) {
          var at = answerLower.indexOf(token);
          if (at !== -1 && (index === -1 || at < index)) {
            index = at;
            length = token.length;
          }
        });
      }
      if (index === -1) return;

      if (!item._faqSnippet) {
        var snippet = document.createElement("p");
        snippet.className = "faq-snippet";
        snippet.hidden = true;
        item.appendChild(snippet);
        item._faqSnippet = snippet;
      }

      var start = Math.max(0, index - 60);
      var end = Math.min(answer.length, index + length + 105);
      if (start > 0) {
        var nextSpace = answer.indexOf(" ", start);
        if (nextSpace !== -1 && nextSpace < index) start = nextSpace + 1;
      }
      if (end < answer.length) {
        var lastSpace = answer.lastIndexOf(" ", end);
        if (lastSpace > index + length + 25) end = lastSpace;
      }

      var p = item._faqSnippet;
      p.textContent = "";
      if (start > 0) p.appendChild(document.createTextNode("\u2026 "));
      appendMarkedText(p, answer.slice(start, end), regex);
      if (end < answer.length) p.appendChild(document.createTextNode(" \u2026"));
      p.hidden = false;
    }

    function applySearch() {
      var rawQuery = searchInput ? searchInput.value.trim() : "";
      var query = normalize(rawQuery);
      var tokens = query ? query.split(/\s+/).filter(Boolean) : [];
      var regex = tokens.length ? new RegExp("(" + tokens.slice().sort(function (a, b) { return b.length - a.length; }).map(escapeRegex).join("|") + ")", "gi") : null;
      var shown = 0;

      questions.forEach(function (btn) {
        var item = itemFor(btn);
        if (!item) return;
        clearSearchDecorations(item);
        var data = btn._faqSearch || { question: normalize(btn.textContent), answer: "" };
        var haystack = data.question + " " + data.answer;
        var show = !query || haystack.indexOf(query) !== -1;
        if (!show && btn._faqReadController && btn._faqReadController.isPlaying()) btn._faqReadController.stop();
        item.hidden = !show;
        if (!show) return;
        shown += 1;
        if (query && regex) {
          highlightTextNodes(questionTextContainer(btn), regex);
          highlightTextNodes(answerInnerFor(item), regex);
          if (data.answer.indexOf(query) !== -1 || tokens.some(function (token) { return data.answer.indexOf(token) !== -1; })) {
            showSnippet(item, data.answerText || data.answer, tokens, regex);
          }
        }
      });

      if (emptyMessage) emptyMessage.hidden = !(query && shown === 0);
      if (resultCount) {
        if (query) {
          resultCount.textContent = (shown === 1 ? "1 matching question" : shown + " matching questions") + " \u00b7 1 filter";
        } else {
          resultCount.textContent = questions.length + (questions.length === 1 ? " question" : " questions");
        }
      }
      updateToggleAll();
    }

    // The search text lives in the page address (?q=refund), so a copied link
    // opens the same filtered FAQ and Back/Forward restore the search box.
    function readQueryFromUrl() {
      var params = new URLSearchParams(window.location.search);
      return params.get("q") || "";
    }

    function stateUrl() {
      var params = new URLSearchParams(window.location.search);
      var query = searchInput ? searchInput.value.trim() : "";
      if (query) params.set("q", query);
      else params.delete("q");
      var search = params.toString();
      return window.location.pathname + (search ? "?" + search : "") + window.location.hash;
    }

    function writeSearchUrl(mode) {
      var next = stateUrl();
      var current = window.location.pathname + window.location.search + window.location.hash;
      if (next === current) return;
      if (mode === "push" && window.history && window.history.pushState) {
        window.history.pushState({ faqSearch: true }, "", next);
      } else if (window.history && window.history.replaceState) {
        window.history.replaceState({ faqSearch: true }, "", next);
      }
    }

    function queueSearchUrl() {
      window.clearTimeout(searchUrlTimer);
      searchUrlTimer = window.setTimeout(function () { writeSearchUrl("push"); }, 350);
    }

    function clearSearch(mode) {
      if (!searchInput) return;
      window.clearTimeout(searchUrlTimer);
      searchInput.value = "";
      applySearch();
      if (liveSearch) liveSearch.sync();
      if (mode !== "none") writeSearchUrl(mode === "replace" ? "replace" : "push");
    }

    // Open a question straight from the live search panel.
    function selectQuestion(btn) {
      var item = itemFor(btn);
      if (!item) return;
      setOpen(btn, true);
      updateToggleAll();
      if (btn.id) {
        try {
          window.history.replaceState(null, "", "#" + btn.id);
        } catch (e) {
          window.location.hash = btn.id;
        }
      }
      window.requestAnimationFrame(function () {
        var heading = item.querySelector(".faq-heading") || item;
        heading.scrollIntoView({ block: "center" });
      });
    }

    if (list && !document.querySelector(".faq-tools")) {
      var tools = document.createElement("div");
      tools.className = "faq-tools filter-sticky";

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

      searchWrap.appendChild(label);
      searchWrap.appendChild(searchInput);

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

      searchInput.addEventListener("input", function () {
        applySearch();
        queueSearchUrl();
      });
      if (window.GCCLiveSearch) {
        liveSearch = window.GCCLiveSearch.attach(searchInput, {
          emptyText: function (query) {
            return "No questions match \u201c" + query + "\u201d.";
          },
          results: function (query) {
            var q = normalize(query);
            if (!q) return [];
            var found = [];
            questions.forEach(function (btn) {
              var item = itemFor(btn);
              if (!item) return;
              var data = btn._faqSearch || { question: normalize(btn.textContent), answer: "" };
              if ((data.question + " " + data.answer).indexOf(q) === -1) return;
              found.push({
                title: cleanText(data.questionText || btn.textContent),
                meta: "FAQ answer",
                onSelect: function () { selectQuestion(btn); }
              });
            });
            return found;
          }
        });
      }

      toggleAll.addEventListener("click", function () {
        var open = !allOpen();
        visibleQuestions().forEach(function (btn) { setOpen(btn, open); });
        updateToggleAll();
      });
    }

    questions.forEach(function (btn) {
      var item = itemFor(btn);
      initSearchData(btn, item);
      questionTextContainer(btn);
      buildReadAloud(btn, item);
      buildCopyLink(btn, item);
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
      if (item.hidden) clearSearch("replace");

      setOpen(btn, true);
      updateToggleAll();
      window.requestAnimationFrame(function () {
        var heading = item.querySelector(".faq-heading");
        if (heading) heading.scrollIntoView({ block: "start" });
      });
    }

    if (searchInput) searchInput.value = readQueryFromUrl();
    applySearch();
    if (liveSearch) liveSearch.sync();
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    window.addEventListener("popstate", function () {
      window.clearTimeout(searchUrlTimer);
      if (!searchInput) return;
      searchInput.value = readQueryFromUrl();
      applySearch();
      if (liveSearch) liveSearch.sync();
    });
  });
})();
