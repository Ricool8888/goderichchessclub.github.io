(function () {
  "use strict";

  // Read aloud for news posts and FAQ answers.
  //
  // The page scripts add a Listen button with GCCReadAloud.create(). The
  // button uses the browser's own speech feature (speechSynthesis) with a
  // voice that the browser reports as local to the device, so no text is sent
  // to an online voice and there are no audio files to download. Only one item
  // reads at a time. The button changes to Stop while it reads, and reading
  // stops when that item closes, another item starts, the visitor presses
  // Escape or leaves the page.
  //
  // If the browser has no speech feature, supported is false and no buttons
  // are added. If no local voice is found, or speech fails, the button resets
  // and a short status message explains what happened.

  var synth = window.speechSynthesis;
  var Utterance = window.SpeechSynthesisUtterance;
  var supported = !!(synth && Utterance && typeof synth.speak === "function");
  var active = null;
  var messageEl = null;
  var messageTimer = 0;
  var VOICE_WAIT_TRIES = 10;
  var VOICE_WAIT_MS = 40;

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

  function paint(controller, playing) {
    var btn = controller.button;
    if (!btn) return;
    btn.classList.toggle("is-playing", playing);
    btn.setAttribute("aria-label", playing ? controller.stopLabel : controller.listenLabel);
    btn.title = playing ? "Stop reading aloud" : "Read this text aloud";
    if (playing) btn.setAttribute("data-read-aloud", "playing");
    else btn.removeAttribute("data-read-aloud");
    var label = btn.querySelector(".listen-label");
    if (label) label.textContent = playing ? "Stop" : "Listen";
  }

  function detachUtterance(token) {
    if (!token.utterance) return;
    token.utterance.onend = null;
    token.utterance.onerror = null;
  }

  function halt() {
    if (!active) return;
    var previous = active;
    active = null;
    if (previous.timer) window.clearTimeout(previous.timer);
    detachUtterance(previous);
    paint(previous.controller, false);
    try {
      if (synth.speaking || synth.pending) synth.cancel();
    } catch (e) { /* speech already stopped */ }
  }

  function finish(token) {
    if (active !== token) return;
    active = null;
    if (token.timer) window.clearTimeout(token.timer);
    detachUtterance(token);
    paint(token.controller, false);
  }

  function fail(token, message) {
    if (active !== token) return;
    finish(token);
    showMessage(message);
  }

  function queueSpeech(token, voice) {
    var utterance = new Utterance(token.text);
    utterance.lang = document.documentElement.lang || "en-CA";
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.voice = voice;
    token.utterance = utterance;

    // Cancel() and speak() can race in some browsers. A short pause after a
    // cancel lets the old utterance clear before the new one starts.
    token.timer = window.setTimeout(function () {
      token.timer = 0;
      if (active !== token) return;
      utterance.onend = function () { finish(token); };
      utterance.onerror = function () {
        fail(token, "Read aloud stopped. Check this device's speech settings.");
      };
      try {
        synth.speak(utterance);
      } catch (e) {
        fail(token, "Read aloud could not start. Check this device's speech settings.");
      }
    }, 30);
  }

  function startWhenReady(token, attempt) {
    if (active !== token) return;
    var voices = getVoices();
    var voice = pickLocalVoice(voices);
    if (voice) {
      queueSpeech(token, voice);
      return;
    }
    if (!voices.length && attempt < VOICE_WAIT_TRIES) {
      token.timer = window.setTimeout(function () {
        token.timer = 0;
        startWhenReady(token, attempt + 1);
      }, VOICE_WAIT_MS);
      return;
    }
    fail(token, "Read aloud is not available on this device.");
  }

  function speak(controller) {
    var text = cleanText(controller.getText());
    if (!text) return;

    // Starting a new item stops whatever was reading before it.
    halt();

    var token = { controller: controller, utterance: null, text: text, timer: 0 };
    active = token;
    paint(controller, true);
    startWhenReady(token, 0);
  }

  function create(options) {
    if (!supported) return null;
    options = options || {};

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

    var controller = {
      button: btn,
      listenLabel: options.listenLabel || "Listen",
      stopLabel: options.stopLabel || "Stop",
      getText: typeof options.getText === "function" ? options.getText : function () { return ""; },
      isPlaying: function () {
        return !!(active && active.controller === controller);
      },
      stop: function () {
        if (active && active.controller === controller) halt();
      }
    };

    paint(controller, false);
    btn.addEventListener("click", function () {
      if (controller.isPlaying()) halt();
      else speak(controller);
    });
    return controller;
  }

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
