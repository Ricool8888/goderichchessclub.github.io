(function () {
  "use strict";

  /*
   * The photo grid itself is written into gallery.html from
   * assets/gallery.json by scripts/render-gallery.mjs, so the photos are part
   * of the page: they load with it, they are there without JavaScript, and
   * search engines can see them. This script adds the enlargement on top -
   * clicking a photo opens the large WebP copy in the lightbox. It also keeps
   * the open photo in the page address (?photo=photo-001), so a copied link
   * opens that photo, and fills the Copy link button in the top bar.
   */

  // Every photo card on the page, in order, so the lightbox can step through
  // them across section boundaries.
  var photos = [];
  var currentPhotoIndex = -1;

  // The card that opened the lightbox, so focus can go back there on close.
  var returnFocusTo = null;

  // Touch gestures: pinch and double-tap zoom, plus drag-down to dismiss.
  var zoomScale = 1;

  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  // Slideshow: the Play / Pause button in the lightbox advances to the next
  // photo after a few seconds. Any other viewer control stops it, and Reduce
  // motion (device setting or footer option) turns it off.
  var SLIDESHOW_DELAY = 4000;
  var slideshowPlaying = false;
  var slideshowTimer = 0;

  function slideshowButton() {
    return document.getElementById("lightboxPlayBtn");
  }

  function clearSlideshowTimer() {
    if (!slideshowTimer) return;
    window.clearTimeout(slideshowTimer);
    slideshowTimer = 0;
  }

  function updateSlideshowButton() {
    var btn = slideshowButton();
    if (!btn) return;
    var reduced = prefersReducedMotion();
    if (reduced && slideshowPlaying) {
      slideshowPlaying = false;
      clearSlideshowTimer();
    }
    btn.disabled = reduced;
    btn.classList.toggle("is-playing", slideshowPlaying);
    var label = btn.querySelector(".slideshow-label");
    if (label) label.textContent = slideshowPlaying ? "Pause" : "Play";
    var text = reduced
      ? "Slideshow is off because Reduce motion is on"
      : (slideshowPlaying ? "Pause slideshow" : "Start slideshow");
    btn.setAttribute("aria-label", text);
    btn.title = reduced
      ? "Slideshow is off because Reduce motion is on"
      : (slideshowPlaying ? "Pause slideshow (P)" : "Start slideshow (P)");
  }

  function stopSlideshow() {
    clearSlideshowTimer();
    slideshowPlaying = false;
    updateSlideshowButton();
  }

  function scheduleNextSlideshowPhoto() {
    clearSlideshowTimer();
    slideshowTimer = window.setTimeout(function () {
      slideshowTimer = 0;
      var overlay = document.getElementById("lightboxOverlay");
      if (!slideshowPlaying || !overlay || !overlay.classList.contains("open")) return;
      if (prefersReducedMotion()) {
        stopSlideshow();
        return;
      }
      showPhoto(currentPhotoIndex + 1);
      scheduleNextSlideshowPhoto();
    }, SLIDESHOW_DELAY);
  }

  function startSlideshow() {
    var overlay = document.getElementById("lightboxOverlay");
    if (!overlay || !overlay.classList.contains("open") || prefersReducedMotion()) {
      updateSlideshowButton();
      return;
    }
    if (slideshowPlaying) return;
    slideshowPlaying = true;
    updateSlideshowButton();
    scheduleNextSlideshowPhoto();
  }

  function toggleSlideshow() {
    if (slideshowPlaying) stopSlideshow();
    else startSlideshow();
  }

  // Full-size neighbours are preloaded so the next / previous tap is instant.
  // The references stay alive until the next photo is shown.
  var preloadedNeighbours = [];

  function resetGestures() {
    zoomScale = 1;
    var overlay = document.getElementById("lightboxOverlay");
    var img = document.getElementById("lightboxImage");
    var content = overlay ? overlay.querySelector(".lightbox-content") : null;
    if (img) img.style.transform = "";
    if (content) content.style.transform = "";
    if (overlay) overlay.classList.remove("is-dragging", "is-snapping", "is-pinching", "has-gesture");
  }

  function captionFor(card) {
    var caption = card.querySelector(".gallery-item-caption");
    return caption ? caption.textContent.trim() : "";
  }

  function altFor(card) {
    var img = card.querySelector("img");
    return img ? img.alt : "";
  }

  function photoIdFor(card) {
    return card.getAttribute("data-photo-id") || "";
  }

  // Keep the open photo in the page address without adding history entries.
  // The photo id is stable, so a copied link opens that photo again.
  function urlForPhoto(id) {
    var params = new URLSearchParams(window.location.search);
    if (id) params.set("photo", id);
    else params.delete("photo");
    var search = params.toString();
    return window.location.pathname + (search ? "?" + search : "") + window.location.hash;
  }

  function currentUrl() {
    return window.location.pathname + window.location.search + window.location.hash;
  }

  function writePhotoUrl(id) {
    var next = urlForPhoto(id);
    if (next === currentUrl()) return;
    if (!window.history || typeof window.history.replaceState !== "function") return;
    try {
      window.history.replaceState(window.history.state, "", next);
    } catch (e) { /* address update not allowed */ }
  }

  // The copied link goes straight to the photo, without any section hash.
  function photoShareUrl(id) {
    var params = new URLSearchParams(window.location.search);
    if (id) params.set("photo", id);
    else params.delete("photo");
    var search = params.toString();
    return window.location.origin + window.location.pathname + (search ? "?" + search : "");
  }

  function thumbFor(card) {
    var img = card.querySelector("img");
    if (!img) return "";
    // The grid uses srcset; the first candidate is the 480 px thumbnail, which
    // is plenty for the small strip and lighter than the grid image.
    var srcset = img.getAttribute("srcset");
    if (srcset) {
      var first = srcset.split(",")[0].trim().split(/\s+/)[0];
      if (first) return first;
    }
    return img.getAttribute("src") || img.src || "";
  }

  function updateThumbs() {
    photos.forEach(function (photo, index) {
      var button = photo.thumbButton;
      if (!button) return;
      var active = index === currentPhotoIndex;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
      button.tabIndex = active ? 0 : -1;
    });
  }

  function centerActiveThumb(animate) {
    var overlay = document.getElementById("lightboxOverlay");
    if (!overlay || !overlay.classList.contains("open")) return;
    var active = overlay.querySelector(".lightbox-thumb.is-active");
    if (!active || typeof active.scrollIntoView !== "function") return;
    var noMotion = prefersReducedMotion();
    try {
      active.scrollIntoView({
        block: "nearest",
        inline: "center",
        behavior: animate && !noMotion ? "smooth" : "auto"
      });
    } catch (e) {
      /* older browsers without scroll options */
    }
  }

  /*
   * Show one photo in the lightbox. Called both when a card is clicked and
   * when the visitor steps to the next / previous photo, so the caption,
   * counter, thumbnails and alt text always match.
   */
  function showPhoto(index) {
    if (!photos.length) return;

    // Wrap around at both ends, so the buttons never dead-end.
    currentPhotoIndex = ((index % photos.length) + photos.length) % photos.length;
    resetGestures();

    var photo = photos[currentPhotoIndex];
    var img = document.getElementById("lightboxImage");
    var caption = document.getElementById("lightboxCaption");
    var counter = document.getElementById("lightboxCounter");

    if (!img) return;

    // The lightbox shows the 1600 px WebP copy from the page, not the camera
    // original.
    img.src = photo.src;
    img.alt = photo.alt;
    caption.textContent = photo.caption;

    if (counter) counter.textContent = currentPhotoIndex + 1 + " of " + photos.length;
    writePhotoUrl(photo.id || "");
    updateThumbs();
    centerActiveThumb(true);
    preloadNeighbours();
  }

  function preloadNeighbours() {
    if (!photos.length) return;
    if (navigator.connection && navigator.connection.saveData) return;
    var wanted = [];
    [1, -1].forEach(function (offset) {
      var photo = photos[((currentPhotoIndex + offset) % photos.length + photos.length) % photos.length];
      if (!photo || !photo.src) return;
      if (photo.src === photos[currentPhotoIndex].src) return;
      if (wanted.indexOf(photo.src) !== -1) return;
      wanted.push(photo.src);
    });
    preloadedNeighbours = wanted.map(function (src) {
      var loader = new Image();
      loader.decoding = "async";
      loader.src = src;
      return loader;
    });
  }

  function openLightbox(index, trigger) {
    returnFocusTo = trigger || document.activeElement;

    var overlay = document.getElementById("lightboxOverlay");
    if (!overlay) return;

    stopSlideshow();
    showPhoto(index);

    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");

    // Move focus into the overlay. The close button is the safest landing
    // spot: it is always present, and the arrow keys are handled for moving
    // between photos.
    var closeBtn = document.getElementById("lightboxCloseBtn");
    if (closeBtn) closeBtn.focus();
    window.requestAnimationFrame(function () { centerActiveThumb(false); });
  }

  function closeLightbox() {
    var overlay = document.getElementById("lightboxOverlay");
    if (!overlay || !overlay.classList.contains("open")) return;

    var wasFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (wasFullscreen) {
      try {
        if (document.exitFullscreen) {
          var exitResult = document.exitFullscreen();
          if (exitResult && typeof exitResult.catch === "function") exitResult.catch(function () {});
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } catch (e) { /* fullscreen was already left */ }
    }

    stopSlideshow();
    resetGestures();
    writePhotoUrl("");
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");

    // Send focus back to the card the visitor came from. Leaving fullscreen
    // can move focus to the page after this runs, so wait a moment in that
    // case before restoring it.
    var focusTarget = returnFocusTo;
    returnFocusTo = null;
    function restoreFocus() {
      if (focusTarget && focusTarget.isConnected) focusTarget.focus();
    }
    if (wasFullscreen) window.setTimeout(restoreFocus, 80);
    else restoreFocus();
  }

  function init() {
    var overlay = document.getElementById("lightboxOverlay");
    var closeBtn = document.getElementById("lightboxCloseBtn");
    var prevBtn = document.getElementById("lightboxPrevBtn");
    var nextBtn = document.getElementById("lightboxNextBtn");
    var fullscreenBtn = document.getElementById("lightboxFullscreenBtn");
    var playBtn = document.getElementById("lightboxPlayBtn");
    var copyBtn = document.getElementById("lightboxCopyBtn");

    function fullscreenSupported() {
      return !!(overlay && (overlay.requestFullscreen || overlay.webkitRequestFullscreen));
    }

    function isFullscreen() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function updateFullscreenButton() {
      if (!fullscreenBtn) return;
      var active = isFullscreen();
      fullscreenBtn.classList.toggle("is-fullscreen", active);
      fullscreenBtn.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen");
      fullscreenBtn.title = active ? "Exit fullscreen (F)" : "Fullscreen (F)";
    }

    function toggleFullscreen() {
      if (!overlay || !overlay.classList.contains("open") || !fullscreenSupported()) return;
      try {
        if (isFullscreen()) {
          if (document.exitFullscreen) {
            var exitResult = document.exitFullscreen();
            if (exitResult && typeof exitResult.catch === "function") exitResult.catch(function () {});
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        } else {
          var request = overlay.requestFullscreen || overlay.webkitRequestFullscreen;
          var result = request.call(overlay);
          if (result && typeof result.catch === "function") result.catch(function () {});
        }
      } catch (e) { /* fullscreen refused by the browser */ }
    }

    if (fullscreenBtn && fullscreenSupported()) {
      fullscreenBtn.hidden = false;
      fullscreenBtn.addEventListener("click", function () {
        stopSlideshow();
        toggleFullscreen();
      });
      updateFullscreenButton();
      document.addEventListener("fullscreenchange", updateFullscreenButton);
      document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
    }

    if (playBtn) {
      updateSlideshowButton();
      playBtn.addEventListener("click", toggleSlideshow);
      if (window.GCCMotion && typeof window.GCCMotion.onChange === "function") {
        window.GCCMotion.onChange(updateSlideshowButton);
      }
      if (window.matchMedia) {
        var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        if (motionQuery) {
          if (typeof motionQuery.addEventListener === "function") motionQuery.addEventListener("change", updateSlideshowButton);
          else if (typeof motionQuery.addListener === "function") motionQuery.addListener(updateSlideshowButton);
        }
      }
    }

    if (copyBtn) {
      if (window.GCCCopy && typeof window.GCCCopy.copyLinkButton === "function") {
        window.GCCCopy.copyLinkButton({
          button: copyBtn,
          className: "lightbox-copy",
          label: "Copy link",
          copiedLabel: "Copied!",
          ariaLabel: "Copy link to this photo",
          getUrl: function () {
            var photo = photos[currentPhotoIndex];
            return photoShareUrl(photo && photo.id ? photo.id : "");
          }
        });
        copyBtn.addEventListener("click", function () { stopSlideshow(); });
      } else {
        copyBtn.hidden = true;
      }
    }

    function openPhotoFromAddress() {
      var params;
      try {
        params = new URLSearchParams(window.location.search);
      } catch (e) {
        return;
      }
      var wanted = params.get("photo") || "";
      if (!wanted) return;
      for (var i = 0; i < photos.length; i++) {
        if (photos[i].id === wanted) {
          openLightbox(i, photos[i].card);
          // The browser can reset focus while it finishes loading a page with
          // an address hash. Put focus back on Close if it landed outside the
          // viewer. A click inside the viewer is left alone.
          if (document.readyState !== "complete") {
            window.addEventListener("load", function () {
              if (!overlay || !overlay.classList.contains("open")) return;
              if (overlay.contains(document.activeElement)) return;
              var close = document.getElementById("lightboxCloseBtn");
              if (!close) return;
              try { close.focus({ preventScroll: true }); } catch (e) { try { close.focus(); } catch (e2) {} }
            }, { once: true });
          }
          return;
        }
      }
    }

    photos = [];

    Array.prototype.slice.call(document.querySelectorAll(".gallery-item")).forEach(function (card) {
      var src = card.dataset.full;
      if (!src) return;

      photos.push({
        id: photoIdFor(card),
        src: src,
        thumb: thumbFor(card),
        caption: captionFor(card),
        alt: altFor(card),
        card: card
      });
    });

    // A strip of small thumbnails below the photo makes it easy to jump
    // around the gallery. It scrolls sideways and snaps the chosen photo to
    // the middle; the active thumbnail has a gold border.
    var thumbStrip = document.getElementById("lightboxThumbs");
    if (thumbStrip) {
      thumbStrip.innerHTML = "";
      photos.forEach(function (photo, index) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "lightbox-thumb";
        button.tabIndex = -1;
        button.setAttribute("aria-label", "Show photo " + (index + 1) + " of " + photos.length);
        button.setAttribute("aria-pressed", "false");

        var thumb = document.createElement("img");
        thumb.src = photo.thumb;
        thumb.alt = "";
        thumb.loading = "lazy";
        thumb.decoding = "async";
        button.appendChild(thumb);

        button.addEventListener("click", (function (photoIndex) {
          return function () {
            stopSlideshow();
            showPhoto(photoIndex);
          };
        })(index));
        thumbStrip.appendChild(button);
        photo.thumbButton = button;
      });
    }

    photos.forEach(function (photo, index) {
      photo.card.addEventListener("click", function () {
        openLightbox(index, photo.card);
      });
    });

    if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
    if (prevBtn) prevBtn.addEventListener("click", function () { stopSlideshow(); showPhoto(currentPhotoIndex - 1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { stopSlideshow(); showPhoto(currentPhotoIndex + 1); });

    if (overlay) {
      overlay.addEventListener("click", function (e) {
        if (e.target === this) closeLightbox();
      });
    }

    /*
     * Escape closes the lightbox, the arrow keys step through the photos,
     * P starts or pauses the slideshow, and Tab stays on the viewer controls
     * instead of wandering off behind the overlay.
     */
    document.addEventListener("keydown", function (e) {
      if (!overlay || !overlay.classList.contains("open")) return;

      if (e.key === "Escape") {
        closeLightbox();
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stopSlideshow();
        showPhoto(currentPhotoIndex - 1);
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        stopSlideshow();
        showPhoto(currentPhotoIndex + 1);
        return;
      }

      if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        if (playBtn) {
          e.preventDefault();
          toggleSlideshow();
        }
        return;
      }

      if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        if (fullscreenSupported()) {
          e.preventDefault();
          stopSlideshow();
          toggleFullscreen();
        }
        return;
      }

      if (e.key === "Tab") {
        // Include the Copy link and Play / Pause buttons and the active
        // thumbnail, so the whole viewer can be reached from the keyboard
        // without stepping through every photo.
        var activeThumb = overlay.querySelector(".lightbox-thumb.is-active");
        var controls = [prevBtn, nextBtn, fullscreenBtn, playBtn, copyBtn, closeBtn, activeThumb].filter(function (el) {
          return !!el && !el.hidden && !el.disabled;
        });
        if (!controls.length) return;
        var at = controls.indexOf(document.activeElement);
        if (at === -1 && document.activeElement && document.activeElement.classList.contains("lightbox-thumb")) {
          at = controls.indexOf(activeThumb);
        }
        if (at === -1) return;
        e.preventDefault();
        var next = e.shiftKey
          ? (at - 1 + controls.length) % controls.length
          : (at + 1) % controls.length;
        controls[next].focus();
      }
    });

    // Touch gestures on the open lightbox:
    // - swipe left / right to change photo
    // - drag down to dismiss, with a spring back for short drags
    // - pinch or double-tap to zoom the photo
    var gesture = null;
    var lastTapTime = 0;

    function setZoom(scale) {
      zoomScale = Math.max(1, Math.min(3, scale));
      var imgEl = document.getElementById("lightboxImage");
      if (!imgEl) return;
      imgEl.style.transform = zoomScale === 1 ? "" : "scale(" + zoomScale.toFixed(3) + ")";
      if (overlay) overlay.classList.toggle("is-zoomed", zoomScale > 1);
    }

    function snapBack() {
      if (!overlay) return;
      var content = overlay.querySelector(".lightbox-content");
      overlay.classList.remove("is-dragging");
      overlay.classList.add("is-snapping");
      if (content) content.style.transform = "";
      window.setTimeout(function () {
        if (overlay.classList.contains("open")) overlay.classList.remove("is-snapping");
      }, 320);
    }

    function touchDistance(a, b) {
      var dx = a.clientX - b.clientX;
      var dy = a.clientY - b.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }

    if (overlay) {
      // Images ignore the pointer (assets/image-protection.js), so listen on
      // the overlay and use the image's on-screen rectangle for double-click
      // zoom instead of listening on the image itself.
      var lightboxImg = document.getElementById("lightboxImage");
      overlay.addEventListener("dblclick", function (e) {
        if (!lightboxImg) return;
        if (e.target.closest && e.target.closest("button, .lightbox-thumbs, .lightbox-caption, .lightbox-counter")) return;
        var rect = lightboxImg.getBoundingClientRect();
        var onImage = rect.width > 0 && rect.height > 0 &&
          e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom;
        if (!onImage) return;
        e.preventDefault();
        stopSlideshow();
        setZoom(zoomScale > 1 ? 1 : 2);
      });

      overlay.addEventListener("touchstart", function (e) {
        if (!overlay.classList.contains("open")) return;
        if (e.target.closest && e.target.closest("button")) { gesture = null; return; }
        if (slideshowPlaying) stopSlideshow();

        if (e.touches.length === 2) {
          var dist = touchDistance(e.touches[0], e.touches[1]);
          gesture = { mode: "pinch", startDist: dist || 1, startZoom: zoomScale };
          var content = overlay.querySelector(".lightbox-content");
          if (content) content.style.transform = "";
          overlay.classList.remove("is-dragging", "is-snapping");
          overlay.classList.add("is-pinching", "has-gesture");
          lastTapTime = 0;
          return;
        }

        if (e.touches.length !== 1) { gesture = null; return; }
        var t = e.touches[0];
        gesture = {
          mode: "",
          startX: t.clientX,
          startY: t.clientY,
          lastDx: 0,
          lastDy: 0,
          startTime: Date.now(),
          moved: false
        };
      }, { passive: true });

      overlay.addEventListener("touchmove", function (e) {
        if (!overlay.classList.contains("open") || !gesture) return;

        if (gesture.mode === "pinch" && e.touches.length === 2) {
          var dist = touchDistance(e.touches[0], e.touches[1]);
          setZoom(gesture.startZoom * (dist / gesture.startDist));
          e.preventDefault();
          return;
        }

        if (gesture.mode === "pinch" || e.touches.length !== 1) return;
        var t = e.touches[0];
        var dx = t.clientX - gesture.startX;
        var dy = t.clientY - gesture.startY;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) gesture.moved = true;

        if (!gesture.mode) {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          if (zoomScale > 1) return;
          if (Math.abs(dy) > Math.abs(dx) * 1.15 && dy > 0) {
            gesture.mode = "dismiss";
            overlay.classList.add("has-gesture", "is-dragging");
            overlay.classList.remove("is-snapping");
          } else if (Math.abs(dx) > Math.abs(dy) * 1.15) {
            gesture.mode = "swipe";
          } else {
            return;
          }
        }

        if (gesture.mode === "dismiss") {
          e.preventDefault();
          var shift = Math.min(Math.max(dy, 0), Math.max(window.innerHeight * 0.6, 200));
          gesture.lastDy = shift;
          if (prefersReducedMotion()) return;
          var content = overlay.querySelector(".lightbox-content");
          if (content) {
            content.style.transform = "translateY(" + shift + "px) scale(" + (1 - Math.min(shift / 1200, 0.08)) + ")";
          }
        } else if (gesture.mode === "swipe") {
          gesture.lastDx = dx;
          gesture.lastDy = dy;
        }
      }, { passive: false });

      overlay.addEventListener("touchend", function (e) {
        if (!overlay.classList.contains("open") || !gesture) return;

        if (gesture.mode === "pinch") {
          if (e.touches.length < 2) {
            overlay.classList.remove("is-pinching");
            if (zoomScale <= 1.05) setZoom(1);
            gesture = null;
          }
          return;
        }

        if (e.touches.length > 0) return;
        var g = gesture;
        gesture = null;
        var touch = e.changedTouches && e.changedTouches[0];

        if (g.mode === "dismiss") {
          var dy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
          var threshold = Math.min(140, window.innerHeight * 0.18);
          if (dy > threshold) closeLightbox();
          else snapBack();
          return;
        }

        if (g.mode === "swipe") {
          var dx = g.lastDx || (touch ? touch.clientX - g.startX : 0);
          var swipeDy = g.lastDy || (touch ? touch.clientY - g.startY : 0);
          if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(swipeDy)) {
            stopSlideshow();
            showPhoto(currentPhotoIndex + (dx < 0 ? 1 : -1));
          }
          return;
        }

        if (!g.moved && touch && Date.now() - g.startTime < 350) {
          var now = Date.now();
          if (now - lastTapTime < 380) {
            setZoom(zoomScale > 1 ? 1 : 2);
            lastTapTime = 0;
          } else {
            lastTapTime = now;
          }
        } else {
          lastTapTime = 0;
        }
      }, { passive: true });

      overlay.addEventListener("touchcancel", function () {
        if (!gesture) return;
        var mode = gesture.mode;
        gesture = null;
        overlay.classList.remove("is-pinching");
        if (mode === "dismiss") snapBack();
      }, { passive: true });
    }

    // A link with ?photo=photo-001 opens that photo as soon as the viewer is
    // ready, and keeps the address for a reload or a shared link.
    openPhotoFromAddress();
  }

  /*
   * Bring back the gallery's fade-in: each card fades and rises as it
   * scrolls into view, and each photo fades in once it has loaded.
   *
   * Both are opt-in. The .gallery-reveal class is only added here, so a
   * visitor whose script never runs - or a search engine reading the page -
   * still sees every photo instead of a grid of empty squares.
   */
  function initReveal() {
    var grids = Array.prototype.slice.call(document.querySelectorAll(".gallery-grid"));
    if (!grids.length) return;

    var cards = Array.prototype.slice.call(document.querySelectorAll(".gallery-item"));

    // No observer, or the visitor asked for less motion: leave everything
    // exactly as it is in the HTML.
    if (!("IntersectionObserver" in window) || prefersReducedMotion()) {
      cards.forEach(function (card) { card.classList.add("gallery-item-visible"); });
      return;
    }

    grids.forEach(function (grid) { grid.classList.add("gallery-reveal"); });

    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("gallery-item-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -60px 0px", threshold: 0.05 });

    cards.forEach(function (card) { revealObserver.observe(card); });

    // Fade each photo in when it finishes loading. A photo that is already
    // decoded from the cache still gets one frame at opacity 0, so the fade
    // does not depend on how fast the connection is.
    cards.forEach(function (card) {
      var img = card.querySelector("img");
      if (!img) return;

      img.classList.add("gallery-image-loading");

      var shown = function () {
        img.classList.remove("gallery-image-loading");
        img.classList.add("gallery-image-loaded");
      };

      if (img.complete && img.naturalWidth) {
        requestAnimationFrame(shown);
      } else {
        img.addEventListener("load", shown, { once: true });
        img.addEventListener("error", shown, { once: true });
      }
    });
  }

  // The grid markup sits above this script, so the cards exist already and
  // the fade can start before the first paint.
  initReveal();

  document.addEventListener("DOMContentLoaded", init);
})();
