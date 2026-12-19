(function () {
  "use strict";

  // Mobile menu: the button toggles it, moves focus into the menu when it
  // opens, and Escape closes it and returns focus to the button. A click
  // anywhere outside closes it. Shared by every page instead of an inline copy
  // in each one.
  //
  // The button's accessible name stays "Menu" (set in the page markup) and
  // aria-expanded carries the open/closed state, so a screen reader does not
  // have to re-read a name that changes under it.
  //
  // Desktop: the same script also draws the sliding highlight pill behind the
  // active menu item. It glides to the item under the pointer or keyboard
  // focus and returns to the active item when the pointer leaves. The pill is
  // hidden below 992px, where the menu opens as a vertical list.
  //
  // The same script adds the small shadow to the sticky header once the page
  // scrolls away from the top. An IntersectionObserver watches a 1px marker
  // at the top of the document, so no scroll listener runs on every frame.
  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("primaryNav");
    if (!toggle || !nav) return;

    function isOpen() {
      return nav.classList.contains("open");
    }

    function setOpen(open, focusFirstLink) {
      nav.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));

      if (!open) return;

      // Opening the menu is the visitor asking to use it, so put focus on its
      // first link instead of leaving it on the button they just pressed.
      var firstLink = nav.querySelector("a");
      if (focusFirstLink && firstLink) firstLink.focus();
    }

    toggle.addEventListener("click", function () {
      var opening = !isOpen();
      setOpen(opening, opening);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape" && event.key !== "Esc") return;
      if (!isOpen()) return;
      setOpen(false);
      toggle.focus();
    });

    document.addEventListener("click", function (event) {
      if (!isOpen()) return;
      var target = event.target;
      if (toggle.contains(target) || nav.contains(target)) return;
      setOpen(false);
    });

    setupNavPill(nav);
    setupHeaderElevation();
  });

  function setupHeaderElevation() {
    var header = document.querySelector(".site-header");
    if (!header) return;

    function setElevated(elevated) {
      header.classList.toggle("is-scrolled", elevated);
    }

    if (window.IntersectionObserver) {
      var sentinel = document.createElement("div");
      sentinel.className = "header-sentinel";
      sentinel.setAttribute("aria-hidden", "true");
      document.body.insertBefore(sentinel, document.body.firstChild);
      var observer = new IntersectionObserver(function (entries) {
        setElevated(!entries[0].isIntersecting);
      }, { threshold: 0 });
      observer.observe(sentinel);
      return;
    }

    // Older browsers: fall back to a passive scroll check.
    function onScroll() {
      setElevated(window.pageYOffset > 4);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function setupNavPill(nav) {
    var items = Array.prototype.slice.call(nav.querySelectorAll(".nav-item"));
    if (!items.length) return;

    var active = nav.querySelector(".nav-item.active") || nav.querySelector('.nav-item[aria-current="page"]');
    var pill = document.createElement("span");
    pill.className = "nav-pill";
    pill.setAttribute("aria-hidden", "true");
    nav.insertBefore(pill, nav.firstChild);

    var hovered = null;
    var focused = null;

    function itemFrom(target) {
      if (!target || !target.closest) return null;
      var item = target.closest(".nav-item");
      return item && nav.contains(item) ? item : null;
    }

    function update() {
      var item = hovered || focused || active;
      if (!item || !item.offsetWidth) {
        pill.classList.remove("is-visible");
        return;
      }
      var gap = parseFloat(window.getComputedStyle(nav).columnGap) || 0;
      // A pill may overhang into the gap without touching the next item.
      var padX = Math.max(2, Math.min(9, gap / 2 - 2));
      pill.style.width = (item.offsetWidth + padX * 2) + "px";
      pill.style.height = (item.offsetHeight + 6) + "px";
      pill.style.transform = "translate3d(" + (item.offsetLeft - padX) + "px, " + (item.offsetTop - 3) + "px, 0)";
      pill.classList.add("is-visible");
    }

    nav.addEventListener("pointerover", function (event) {
      var item = itemFrom(event.target);
      if (!item) return;
      hovered = item;
      update();
    });

    nav.addEventListener("pointerout", function (event) {
      if (!itemFrom(event.target)) return;
      hovered = itemFrom(event.relatedTarget);
      update();
    });

    nav.addEventListener("focusin", function (event) {
      var item = itemFrom(event.target);
      if (!item) return;
      focused = item;
      update();
    });

    nav.addEventListener("focusout", function (event) {
      focused = itemFrom(event.relatedTarget);
      update();
    });

    window.addEventListener("resize", update);
    if (window.ResizeObserver) new ResizeObserver(update).observe(nav);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);

    update();
    // Switch the glide on only after the first position is set, so the pill
    // does not fly in from the corner on page load.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        pill.classList.add("is-ready");
      });
    });
  }
})();
