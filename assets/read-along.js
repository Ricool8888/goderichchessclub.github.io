(function () {
  "use strict";

  // Listen buttons for a whole guide or page.
  //
  // The markup marks the container with data-read-along="guide" or "page" and
  // an empty element with data-read-along-slot where the button goes. The
  // button name comes from the container's aria-labelledby element (its tab)
  // or its first heading, so renaming a guide renames its button too;
  // data-read-along-title is an optional fallback. assets/read-aloud.js does
  // the speaking with a local voice from the browser and handles Stop, one
  // item at a time, Escape and page leave.
  //
  // The button reads the visible text inside the container. Decorative pieces
  // (aria-hidden), scripts and the button's own slot are skipped, so the words
  // on the page stay exactly as written. If the browser has no speech feature,
  // no button is added. Reading stops when the container is hidden, such as
  // when its tab closes.

  var BLOCK_TAGS = /^(p|div|li|ul|ol|h[1-6]|section|article|aside|blockquote|tr|td|th|dt|dd|br|figure|figcaption)$/;

  function cleanText(text) {
    return String(text || "")
      .replace(/[\u2190-\u2193]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function textFrom(container) {
    var parts = [];

    function walk(node) {
      if (node.nodeType === 3) {
        parts.push(node.nodeValue);
        return;
      }
      if (node.nodeType !== 1) return;
      var tag = node.tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template") return;
      if (node.getAttribute("aria-hidden") === "true") return;
      if (node.hasAttribute("data-read-along-skip")) return;
      if (node.hasAttribute("data-read-along-slot")) return;
      if (node.hidden) return;

      var block = BLOCK_TAGS.test(tag);
      if (block) parts.push(" ");
      for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
      if (block) parts.push(" ");
    }

    walk(container);
    return cleanText(parts.join(""));
  }

  function titleFor(container) {
    var ids = (container.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean);
    for (var i = 0; i < ids.length; i++) {
      var labelled = document.getElementById(ids[i]);
      var labelledText = labelled ? cleanText(labelled.textContent) : "";
      if (labelledText) return labelledText;
    }
    var heading = container.querySelector("h1, h2, h3");
    var headingText = heading ? cleanText(heading.textContent) : "";
    if (headingText) return headingText;
    return cleanText(container.getAttribute("data-read-along-title")) || cleanText(document.title);
  }

  function build(container) {
    if (!window.GCCReadAloud || !window.GCCReadAloud.supported) return;
    var slot = container.querySelector("[data-read-along-slot]");
    if (!slot) return;

    var kind = container.getAttribute("data-read-along") === "page" ? "page" : "guide";
    var what = kind === "page" ? "this page" : "the guide";
    var title = titleFor(container);
    var controller = window.GCCReadAloud.create({
      className: "read-along-btn",
      listenLabel: title ? "Listen to " + what + ": " + title : "Listen to " + what,
      stopLabel: title ? "Stop reading " + what + ": " + title : "Stop reading " + what,
      getText: function () { return textFrom(container); },
      getTextMap: function () {
        if (typeof window.GCCReadAloud.mapDom !== "function") return null;
        return window.GCCReadAloud.mapDom([container], { blockTags: BLOCK_TAGS, replaceArrows: true });
      }
    });
    if (!controller) return;

    slot.appendChild(controller.controls);

    // Reading stops when the panel is hidden, for example when its tab closes.
    if (window.MutationObserver) {
      var observer = new MutationObserver(function () {
        if (container.hidden) controller.stop();
      });
      observer.observe(container, { attributes: true, attributeFilter: ["hidden"] });
    }
  }

  function init() {
    var containers = document.querySelectorAll("[data-read-along]");
    for (var i = 0; i < containers.length; i++) build(containers[i]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
