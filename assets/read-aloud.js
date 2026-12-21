(function () {
  "use strict";

  // Read aloud for news posts, FAQ answers and guides.
  //
  // The page scripts add the controls with GCCReadAloud.create(): a Listen /
  // Stop button, a Pause / Resume button (shown while something is reading or
  // paused), and Slow / Normal / Fast speed choices. The speed is saved in the
  // visitor's browser (localStorage) and used by every Listen control on the
  // page. All of them use the browser's own speech feature (speechSynthesis)
  // with a voice that the browser reports as local to the device, so no text
  // is sent to an online voice and there are no audio files to download. Only
  // one item reads at a time.
  //
  // The Listen button changes to Stop while it reads. Reading stops when that
  // item closes, another item starts, the visitor presses Escape or leaves the
  // page. Pause keeps the reading place so Resume can continue from the same
  // word. Speed changes apply to the current reading from the last word the
  // browser reported, or from the start if the browser has not reported one.
  //
  // If the browser has no speech feature, supported is false and no controls
  // are added. If no local voice is found, or speech fails, the controls
  // reset and a short status message explains what happened.

  var synth = window.speechSynthesis;
  var Utterance = window.SpeechSynthesisUtterance;
  var supported = !!(synth && Utterance && typeof synth.speak === "function");
  var SPEED_KEY = "gcc-read-aloud-speed";
  var SPEEDS = {
    slow: { rate: 0.8 },
    normal: { rate: 1 },
    fast: { rate: 1.25 }
  };
  var SPEED_ORDER = ["slow", "normal", "fast"];
  var active = null;
  var controllers = [];
  var speed = "normal";
  var messageEl = null;
  var messageTimer = 0;
  var VOICE_WAIT_TRIES = 10;
  var VOICE_WAIT_MS = 40;

  function speedName(value) {
    return value === "slow" || value === "normal" || value === "fast" ? value : null;
  }

  function loadSpeed() {
    var saved = null;
    try {
      saved = window.localStorage.getItem(SPEED_KEY);
    } catch (e) { /* storage unavailable: use normal speed */ }
    var valid = speedName(saved);
    if (valid) speed = valid;
  }

  function saveSpeed(value) {
    try {
      window.localStorage.setItem(SPEED_KEY, value);
    } catch (e) { /* storage unavailable: keep this visit's choice */ }
  }

  function cleanText(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function joinSentence(lead, body) {
    lead = cleanText(lead);
    body = cleanText(body);
    if (!lead) return body;
    if (!body) return lead;
    return /[.!?]$/.test(lead) ? lead + " " + body : lead + ". " + body;
  }

  function showMessage(message) {
    if (!document.body) return;
    if (!messageEl) {
      messageEl = document.createElement("div");
      messageEl.className = "read-aloud-toast";
      messageEl.setAttribute("role", "status");
      messageEl.setAttribute("aria-live", "polite");
      messageEl.setAttribute("aria-atomic", "true");
      document.body.appendChild(messageEl);
    }
    window.clearTimeout(messageTimer);
    messageEl.textContent = message;
    messageEl.classList.add("is-visible");
    messageTimer = window.setTimeout(function () {
      messageEl.classList.remove("is-visible");
    }, 4200);
  }

  function getVoices() {
    if (!supported || typeof synth.getVoices !== "function") return [];
    try {
      return synth.getVoices() || [];
    } catch (e) {
      return [];
    }
  }

  // Only a voice the browser marks as local is used. Some browsers load their
  // voice list a moment after the page opens, so startWhenReady waits briefly
  // when the list is still empty.
  function pickLocalVoice(voices) {
    var lang = String(document.documentElement.lang || "en").toLowerCase().replace("_", "-");
    var base = lang.split("-")[0];
    var localMatch = null;
    var localBase = null;
    for (var i = 0; i < voices.length; i++) {
      var voice = voices[i];
      if (!voice || !voice.localService) continue;
      var voiceLang = String(voice.lang || "").toLowerCase().replace("_", "-");
      if (voiceLang === lang) {
        localMatch = voice;
        break;
      }
      if (!localBase && voiceLang.split("-")[0] === base) localBase = voice;
    }
    return localMatch || localBase;
  }

  function syncSpeedButtons() {
    controllers.forEach(function (controller) {
      controller.speedButtons.forEach(function (button) {
        var pressed = button.getAttribute("data-speed") === speed;
        button.setAttribute("aria-pressed", pressed ? "true" : "false");
      });
    });
  }

  function paint(controller, state) {
    var btn = controller.button;
    var pauseBtn = controller.pauseButton;
    var playing = state === "playing" || state === "paused";
    if (btn) {
      btn.classList.toggle("is-playing", playing);
      btn.setAttribute("aria-label", playing ? controller.stopLabel : controller.listenLabel);
      btn.title = playing ? "Stop reading aloud" : "Read this text aloud";
      if (state === "idle") btn.removeAttribute("data-read-aloud");
      else btn.setAttribute("data-read-aloud", state === "paused" ? "paused" : "playing");
      var label = btn.querySelector(".listen-label");
      if (label) label.textContent = playing ? "Stop" : "Listen";
    }
    if (!pauseBtn) return;

    var paused = state === "paused";
    var show = playing;
    // Do not drop focus when the Pause button hides as reading ends.
    if (!show && document.activeElement === pauseBtn) {
      try { btn.focus({ preventScroll: true }); } catch (e) { try { btn.focus(); } catch (e2) {} }
    }
    pauseBtn.hidden = !show;
    pauseBtn.classList.toggle("is-paused", paused);
    pauseBtn.setAttribute("aria-label", paused ? "Resume reading" : "Pause reading");
    pauseBtn.title = paused ? "Resume reading aloud" : "Pause reading aloud";
    var pauseLabel = pauseBtn.querySelector(".listen-pause-label");
    if (pauseLabel) pauseLabel.textContent = paused ? "Resume" : "Pause";
  }

  function detachUtterance(token) {
    if (!token || !token.utterance) return;
    token.utterance.onstart = null;
    token.utterance.onboundary = null;
    token.utterance.onend = null;
    token.utterance.onerror = null;
  }

  function clearUtterance(token) {
    if (!token) return;
    if (token.timer) {
      window.clearTimeout(token.timer);
      token.timer = 0;
    }
    detachUtterance(token);
    token.utterance = null;
  }

  // Cancel any current speech and make sure a paused synth is released, so the
  // next speak() is not held while the engine still thinks it is paused.
  function cancelSpeech() {
    try {
      synth.cancel();
    } catch (e) { /* speech already stopped */ }
    try {
      if (synth.paused && typeof synth.resume === "function") synth.resume();
    } catch (e2) { /* ignore */ }
  }

  function finish(token) {
    if (active !== token) return;
    active = null;
    clearUtterance(token);
    token.paused = false;
    token.nativePaused = false;
    paint(token.controller, "idle");
  }

  function fail(token, message) {
    if (active !== token) return;
    finish(token);
    showMessage(message);
  }

  function halt() {
    if (!active) return;
    var previous = active;
    active = null;
    clearUtterance(previous);
    previous.paused = false;
    previous.nativePaused = false;
    paint(previous.controller, "idle");
    cancelSpeech();
  }

  function queueSpeech(token, voice, startIndex) {
    var at = Math.max(0, Math.min(token.text.length, startIndex || 0));
    var utterance = new Utterance(token.text.slice(at));
    utterance.lang = document.documentElement.lang || "en-CA";
    utterance.rate = SPEEDS[speed].rate;
    utterance.pitch = 1;
    utterance.voice = voice;
    token.utterance = utterance;
    token.voice = voice;
    token.offset = at;
    token.boundaryIndex = at;

    // Cancel() and speak() can race in some browsers. A short pause after a
    // cancel lets the old utterance clear before the new one starts.
    token.timer = window.setTimeout(function () {
      token.timer = 0;
      if (active !== token || token.paused) return;
      utterance.onboundary = function (event) {
        if (active !== token) return;
        if (event && typeof event.charIndex === "number") {
          var index = token.offset + event.charIndex;
          if (index >= 0) token.boundaryIndex = Math.min(token.text.length, index);
        }
      };
      utterance.onend = function () {
        if (active !== token) return;
        finish(token);
      };
      utterance.onerror = function () {
        if (active !== token) return;
        fail(token, "Read aloud stopped. Check this device's speech settings.");
      };
      try {
        synth.speak(utterance);
      } catch (e) {
        fail(token, "Read aloud could not start. Check this device's speech settings.");
      }
    }, 30);
  }

  function startWhenReady(token, attempt, startIndex) {
    if (active !== token || token.paused) return;
    var voices = getVoices();
    var voice = token.voice || pickLocalVoice(voices);
    if (voice) {
      token.voice = voice;
      queueSpeech(token, voice, startIndex === undefined ? token.boundaryIndex : startIndex);
      return;
    }
    if (!voices.length && attempt < VOICE_WAIT_TRIES) {
      token.timer = window.setTimeout(function () {
        token.timer = 0;
        startWhenReady(token, attempt + 1, startIndex);
      }, VOICE_WAIT_MS);
      return;
    }
    fail(token, "Read aloud is not available on this device.");
  }

  function pauseReading(token) {
    if (active !== token || token.paused) return;
    token.pauseIndex = Math.max(0, Math.min(token.text.length, token.boundaryIndex || 0));
    token.paused = true;

    var nativePaused = false;
    if (typeof synth.pause === "function" && synth.speaking) {
      try {
        synth.pause();
        nativePaused = !!synth.paused;
      } catch (e) {
        nativePaused = false;
      }
    }
    token.nativePaused = nativePaused;
    if (!nativePaused) {
      // Some engines cannot pause or have not started yet: stop the speech and
      // remember the place so Resume can start again from the same word.
      clearUtterance(token);
      cancelSpeech();
    }
    paint(token.controller, "paused");
  }

  function resumeReading(token) {
    if (active !== token || !token.paused) return;
    token.paused = false;

    if (token.nativePaused) {
      token.nativePaused = false;
      var resumed = false;
      try {
        if (typeof synth.resume === "function") {
          synth.resume();
          resumed = !synth.paused;
        }
      } catch (e) {
        resumed = false;
      }
      if (resumed) {
        paint(token.controller, "playing");
        return;
      }
      clearUtterance(token);
      cancelSpeech();
    } else {
      clearUtterance(token);
    }

    paint(token.controller, "playing");
    var startAt = Math.max(0, Math.min(token.text.length, token.pauseIndex || 0));
    if (startAt >= token.text.length) {
      finish(token);
      return;
    }
    startWhenReady(token, 0, startAt);
  }

  function restartAt(token, index) {
    if (active !== token) return;
    var at = Math.max(0, Math.min(token.text.length, index || 0));
    clearUtterance(token);
    token.nativePaused = false;
    cancelSpeech();
    if (at >= token.text.length) {
      finish(token);
      return;
    }
    if (token.voice) queueSpeech(token, token.voice, at);
    else startWhenReady(token, 0, at);
  }

  function applySpeedToActive(token) {
    if (!token || active !== token) return;
    if (token.paused) {
      // Stay paused. Release a native pause so Resume starts again cleanly at
      // the new speed.
      if (token.nativePaused) {
        token.nativePaused = false;
        clearUtterance(token);
        cancelSpeech();
      }
      return;
    }
    restartAt(token, token.boundaryIndex);
  }

  function setSpeed(next) {
    if (!speedName(next) || next === speed) return;
    speed = next;
    saveSpeed(speed);
    syncSpeedButtons();
    if (active) applySpeedToActive(active);
  }

  function speak(controller) {
    var text = cleanText(controller.getText());
    if (!text) return;

    // Starting a new item stops whatever was reading before it.
    halt();

    var token = {
      controller: controller,
      utterance: null,
      text: text,
      timer: 0,
      voice: null,
      offset: 0,
      boundaryIndex: 0,
      pauseIndex: 0,
      paused: false,
      nativePaused: false
    };
    active = token;
    paint(controller, "playing");
    startWhenReady(token, 0, 0);
  }

  function create(options) {
    if (!supported) return null;
    options = options || {};

    var wrap = document.createElement("span");
    wrap.className = "listen-controls";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "listen-btn" + (options.className ? " " + options.className : "");
    btn.innerHTML =
      '<svg class="listen-icon listen-icon-listen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
      '</svg>' +
      '<svg class="listen-icon listen-icon-stop" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
        '<rect x="6" y="6" width="12" height="12" rx="2"/>' +
      '</svg>' +
      '<span class="listen-label">Listen</span>';

    var pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "listen-pause-btn";
    pauseBtn.hidden = true;
    pauseBtn.innerHTML =
      '<svg class="listen-icon listen-icon-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
        '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>' +
      '</svg>' +
      '<svg class="listen-icon listen-icon-resume" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
        '<path d="M8 5v14l11-7z"/>' +
      '</svg>' +
      '<span class="listen-pause-label">Pause</span>';

    var speedGroup = document.createElement("span");
    speedGroup.className = "listen-speed";
    speedGroup.setAttribute("role", "group");
    speedGroup.setAttribute("aria-label", "Reading speed");
    speedGroup.title = "Reading speed";

    var speedButtons = [];
    SPEED_ORDER.forEach(function (name) {
      var speedBtn = document.createElement("button");
      speedBtn.type = "button";
      speedBtn.className = "listen-speed-btn";
      speedBtn.setAttribute("data-speed", name);
      speedBtn.setAttribute("aria-pressed", name === speed ? "true" : "false");
      speedBtn.textContent = name.charAt(0).toUpperCase() + name.slice(1);
      speedBtn.title = name === "slow" ? "Read slowly" : (name === "fast" ? "Read quickly" : "Read at normal speed");
      speedBtn.addEventListener("click", function () { setSpeed(name); });
      speedGroup.appendChild(speedBtn);
      speedButtons.push(speedBtn);
    });

    wrap.appendChild(btn);
    wrap.appendChild(pauseBtn);
    wrap.appendChild(speedGroup);

    var controller = {
      button: btn,
      controls: wrap,
      pauseButton: pauseBtn,
      speedButtons: speedButtons,
      listenLabel: options.listenLabel || "Listen",
      stopLabel: options.stopLabel || "Stop",
      getText: typeof options.getText === "function" ? options.getText : function () { return ""; },
      isPlaying: function () {
        return !!(active && active.controller === controller);
      },
      isPaused: function () {
        return !!(active && active.controller === controller && active.paused);
      },
      stop: function () {
        if (active && active.controller === controller) halt();
      }
    };

    controllers.push(controller);
    paint(controller, "idle");

    btn.addEventListener("click", function () {
      if (controller.isPlaying()) halt();
      else speak(controller);
    });
    pauseBtn.addEventListener("click", function () {
      if (!active || active.controller !== controller) return;
      if (active.paused) resumeReading(active);
      else pauseReading(active);
    });
    return controller;
  }

  loadSpeed();

  window.addEventListener("storage", function (event) {
    if (event.key !== SPEED_KEY && event.key !== null) return;
    var next = speedName(event.newValue) || "normal";
    if (next === speed) return;
    speed = next;
    syncSpeedButtons();
  });

  window.GCCReadAloud = {
    supported: supported,
    create: create,
    stop: halt,
    joinSentence: joinSentence
  };

  window.addEventListener("pagehide", halt);
  window.addEventListener("beforeunload", halt);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && active) halt();
  });
})();
