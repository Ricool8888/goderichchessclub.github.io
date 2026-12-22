(function () {
  "use strict";

  // Read aloud for news posts, FAQ answers and guides.
  //
  // The page scripts add the controls with GCCReadAloud.create(): a Listen /
  // Stop button, a Pause / Resume button (shown while something is reading or
  // paused), Slow / Normal / Fast speed choices, and a local voice choice when
  // the device offers more than one usable voice. All of them use the
  // browser's own speech feature (speechSynthesis) with a voice that the
  // browser reports as local to the device, so no text is sent to an online
  // voice and there are no audio files to download. Only one item reads at a
  // time. The speed is saved in the browser as gcc-read-aloud-speed and the
  // voice choice as gcc-read-aloud-voice; every Listen control on the page
  // shares both choices. Clear saved settings in the footer removes both keys
  // and resets the choices to Normal speed and the default local voice.
  //
  // The Listen button changes to Stop while it reads. Reading stops when that
  // item closes, another item starts, the visitor presses Escape or leaves the
  // page. Pause keeps the reading place so Resume can continue from the same
  // word. Speed or voice changes apply to the current reading from the last
  // word the browser reported. If the browser has not reported a word, Pause,
  // Resume, speed changes and voice changes start again from the start.
  //
  // Where the browser reports word positions and supports the CSS Custom
  // Highlight API, the sentence being read is highlighted while the voice
  // speaks. The highlight is painted by the browser and does not change the
  // page text. Browsers without either feature still read aloud, without a
  // sentence highlight. A highlight is only shown after the browser reports a
  // real word position, so nothing is marked if the browser does not report
  // positions or the text map has changed.
  //
  // If the browser has no speech feature, supported is false and no controls
  // are added. If no local voice is found, or speech fails, the controls
  // reset and a short status message explains what happened.

  var synth = window.speechSynthesis;
  var Utterance = window.SpeechSynthesisUtterance;
  var supported = !!(synth && Utterance && typeof synth.speak === "function");
  var SPEED_KEY = "gcc-read-aloud-speed";
  var VOICE_KEY = "gcc-read-aloud-voice";
  var HIGHLIGHT_NAME = "gcc-read-aloud";
  var SPEEDS = {
    slow: 0.8,
    normal: 1,
    fast: 1.25
  };
  var SPEED_ORDER = ["slow", "normal", "fast"];
  var BLOCK_TAGS = /^(p|div|li|ul|ol|h[1-6]|section|article|aside|blockquote|tr|td|th|dt|dd|br|figure|figcaption)$/;
  var active = null;
  var controllers = [];
  var speed = "normal";
  var voiceChoice = null;
  var messageEl = null;
  var messageTimer = 0;
  var VOICE_WAIT_TRIES = 10;
  var VOICE_WAIT_MS = 40;

  function speedName(value) {
    return value === "slow" || value === "normal" || value === "fast" ? value : null;
  }

  function validVoiceKey(value) {
    return typeof value === "string" && value.length > 0 && value.length <= 400 ? value : null;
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

  function loadVoice() {
    var saved = null;
    try {
      saved = window.localStorage.getItem(VOICE_KEY);
    } catch (e) { /* storage unavailable: use the default local voice */ }
    voiceChoice = validVoiceKey(saved);
  }

  function saveVoice(value) {
    try {
      window.localStorage.setItem(VOICE_KEY, value);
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

  // Map the readable text under some root elements back to the text nodes it
  // came from. The returned text matches the old visible-text cleaning: runs
  // of spaces become one space, blocks are separated by a space, and arrows
  // can be replaced with a space for guides. chars[i] is the text node and
  // offset for text[i], or null for a space. breaks holds the text offsets
  // where one block ends and the next begins. Nothing in the page is changed.
  function buildDomMap(roots, options) {
    options = options || {};
    var blockTags = options.blockTags || BLOCK_TAGS;
    var replaceArrows = !!options.replaceArrows;
    var out = [];
    var chars = [];
    var breaks = [];

    function isSpaceChar(ch) {
      if (replaceArrows) {
        var code = ch.charCodeAt(0);
        if (code >= 0x2190 && code <= 0x2193) return true;
      }
      return /\s/.test(ch);
    }

    function addSpace() {
      if (out.length && out[out.length - 1] !== " ") {
        out.push(" ");
        chars.push(null);
      }
    }

    function shouldSkip(node) {
      var tag = node.tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template") return true;
      if (node.getAttribute("aria-hidden") === "true") return true;
      if (node.hasAttribute("data-read-along-skip")) return true;
      if (node.hasAttribute("data-read-along-slot")) return true;
      if (node.hidden) return true;
      if (typeof options.skip === "function" && options.skip(node)) return true;
      return false;
    }

    function walk(node) {
      if (node.nodeType === 3) {
        var value = node.nodeValue || "";
        for (var i = 0; i < value.length; i++) {
          var ch = value.charAt(i);
          if (isSpaceChar(ch)) {
            addSpace();
          } else {
            out.push(ch);
            chars.push({ node: node, offset: i });
          }
        }
        return;
      }
      if (node.nodeType !== 1) return;
      if (shouldSkip(node)) return;
      var tag = node.tagName.toLowerCase();
      var block = blockTags.test(tag);
      if (block) {
        addSpace();
        breaks.push(out.length);
      }
      for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
      if (block) {
        addSpace();
        breaks.push(out.length);
      }
    }

    (roots || []).forEach(function (root) {
      if (!root) return;
      if (root.nodeType === 1 || root.nodeType === 9 || root.nodeType === 11) walk(root);
    });

    while (out.length && out[out.length - 1] === " ") {
      out.pop();
      chars.pop();
    }

    var cleanBreaks = [];
    breaks.forEach(function (pos) {
      if (pos > 0 && pos < out.length) cleanBreaks.push(pos);
    });
    cleanBreaks.sort(function (a, b) { return a - b; });
    var uniqueBreaks = [];
    cleanBreaks.forEach(function (pos) {
      if (uniqueBreaks[uniqueBreaks.length - 1] !== pos) uniqueBreaks.push(pos);
    });

    return { text: out.join(""), chars: chars, breaks: uniqueBreaks };
  }

  function joinTextMaps(lead, body) {
    var empty = { text: "", chars: [], breaks: [] };
    lead = lead || empty;
    body = body || empty;
    if (!lead.text) return body;
    if (!body.text) return lead;
    var sep = /[.!?]$/.test(lead.text) ? " " : ". ";
    var chars = (lead.chars || []).slice();
    for (var i = 0; i < sep.length; i++) chars.push(null);
    var offset = lead.text.length + sep.length;
    var breaks = (lead.breaks || []).slice();
    (body.breaks || []).forEach(function (pos) { breaks.push(pos + offset); });
    breaks.sort(function (a, b) { return a - b; });
    var unique = [];
    breaks.forEach(function (pos) {
      if (unique[unique.length - 1] !== pos) unique.push(pos);
    });
    return {
      text: lead.text + sep + body.text,
      chars: chars.concat(body.chars || []),
      breaks: unique
    };
  }

  function highlightSupported() {
    return !!(window.CSS && window.CSS.highlights && typeof window.Highlight === "function");
  }

  function clearHighlight() {
    if (!highlightSupported()) return;
    try {
      window.CSS.highlights.delete(HIGHLIGHT_NAME);
    } catch (e) { /* ignore */ }
  }

  // Common short forms that end with a period but do not end a sentence.
  function isAbbreviationEnd(text, index) {
    var start = index;
    while (start > 0 && !/\s/.test(text.charAt(start - 1))) start--;
    var token = text.slice(start, index + 1).replace(/^[^a-z0-9]+/i, "").toLowerCase();
    if (!token || token.charAt(token.length - 1) !== ".") return false;
    if (/^(?:[a-z]\.){2,}$/.test(token)) return true;
    if (/^[a-z]\.$/.test(token)) return true;
    return /^(?:mr|mrs|ms|dr|prof|st|vs|v|no|nos|jr|sr|rev|gen|col|lt|sgt|capt|approx|fig|dept|est|al)\.$/.test(token);
  }

  // Split the mapped text into sentence ranges using the block breaks and the
  // ends of sentences (. ! ? followed by a space, with any closing quote or
  // bracket after the punctuation kept in the sentence).
  function buildSentences(map) {
    if (!map || !map.text) return [];
    var text = map.text;
    var len = text.length;
    var cuts = [0, len];
    function addCut(pos) {
      if (pos > 0 && pos < len) cuts.push(pos);
    }
    (map.breaks || []).forEach(addCut);
    for (var i = 0; i < len; i++) {
      var ch = text.charAt(i);
      if (ch === "." || ch === "!" || ch === "?") {
        if (ch === "." && isAbbreviationEnd(text, i)) continue;
        var j = i + 1;
        while (j < len && /["'”’)\]}»]/.test(text.charAt(j))) j++;
        if (j < len && /\s/.test(text.charAt(j))) {
          while (j < len && /\s/.test(text.charAt(j))) j++;
          addCut(j);
        }
      }
    }
    cuts.sort(function (a, b) { return a - b; });
    var unique = [];
    cuts.forEach(function (pos) {
      if (unique[unique.length - 1] !== pos) unique.push(pos);
    });
    var sentences = [];
    for (var k = 0; k < unique.length - 1; k++) {
      var start = unique[k];
      var end = unique[k + 1];
      while (start < end && /\s/.test(text.charAt(start))) start++;
      while (end > start && /\s/.test(text.charAt(end - 1))) end--;
      if (end > start) sentences.push({ start: start, end: end });
    }
    if (!sentences.length && len) sentences.push({ start: 0, end: len });
    return sentences;
  }

  function sentenceAt(token, index) {
    var sentences = token.sentences;
    if (!sentences || !sentences.length) return null;
    var chosen = sentences[0];
    for (var i = 0; i < sentences.length; i++) {
      if (index >= sentences[i].start) chosen = sentences[i];
      else break;
    }
    return chosen;
  }

  function rangeForSentence(token, sentence) {
    var chars = token.textMap && token.textMap.chars;
    if (!chars) return null;
    var startPos = null;
    var endPos = null;
    for (var i = sentence.start; i < sentence.end; i++) {
      if (chars[i]) { startPos = chars[i]; break; }
    }
    for (var j = sentence.end - 1; j >= sentence.start; j--) {
      if (chars[j]) { endPos = chars[j]; break; }
    }
    if (!startPos || !endPos) return null;
    if (!startPos.node || !startPos.node.isConnected || !endPos.node || !endPos.node.isConnected) return null;
    var range = document.createRange();
    try {
      range.setStart(startPos.node, startPos.offset);
      range.setEnd(endPos.node, endPos.offset + 1);
    } catch (e) {
      return null;
    }
    return range.collapsed ? null : range;
  }

  // Search decorations can replace text nodes with marks while a reading is
  // active. Build the map again if the current sentence's nodes are gone; the
  // spoken text must stay the same.
  function refreshTextMap(token) {
    if (!token || typeof token.controller.getTextMap !== "function") return false;
    var fresh = null;
    try {
      fresh = token.controller.getTextMap();
    } catch (e) {
      return false;
    }
    if (!fresh || fresh.text !== token.text || !fresh.chars || fresh.chars.length !== token.text.length) return false;
    token.textMap = fresh;
    token.sentences = buildSentences(fresh);
    return true;
  }

  function updateHighlight(token) {
    if (!token || active !== token || !token.textMap || !token.boundarySeen || !highlightSupported()) return;
    var sentence = sentenceAt(token, token.boundaryIndex);
    if (!sentence) {
      clearHighlight();
      return;
    }
    var range = rangeForSentence(token, sentence);
    if (!range && refreshTextMap(token)) {
      sentence = sentenceAt(token, token.boundaryIndex);
      range = sentence ? rangeForSentence(token, sentence) : null;
    }
    if (!range) {
      clearHighlight();
      return;
    }
    try {
      window.CSS.highlights.set(HIGHLIGHT_NAME, new window.Highlight(range));
    } catch (e) {
      clearHighlight();
    }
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

  function pageLang() {
    return String(document.documentElement.lang || "en").toLowerCase().replace("_", "-");
  }

  function voiceKey(voice) {
    return String(voice.voiceURI || voice.name || "") + "|" + String(voice.lang || "");
  }

  function voiceLabel(voice) {
    var name = String(voice.name || voice.voiceURI || "Voice");
    var lang = String(voice.lang || "");
    return lang ? name + " (" + lang + ")" : name;
  }

  // Only voices the browser marks as local, in the page language or a dialect
  // of its base language, are offered and used. Online voices are never used.
  function usableLocalVoices(voices) {
    var lang = pageLang();
    var base = lang.split("-")[0];
    return (voices || []).filter(function (voice) {
      if (!voice || !voice.localService) return false;
      var voiceLang = String(voice.lang || "").toLowerCase().replace("_", "-");
      return voiceLang === lang || voiceLang.split("-")[0] === base;
    });
  }

  function findVoiceByKey(voices, key) {
    if (!key) return null;
    for (var i = 0; i < voices.length; i++) {
      var voice = voices[i];
      if (voice && voiceKey(voice) === key) return voice;
    }
    return null;
  }

  function pickLocalVoice(voices) {
    var lang = pageLang();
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

  function selectedVoice(voices) {
    var available = usableLocalVoices(voices);
    var saved = findVoiceByKey(available, voiceChoice);
    if (saved) return saved;
    return pickLocalVoice(available);
  }

  function refreshVoiceControls() {
    var available = usableLocalVoices(getVoices());
    var current = selectedVoice(getVoices());
    controllers.forEach(function (controller) {
      if (!controller.voiceField || !controller.voiceSelect) return;
      var select = controller.voiceSelect;
      var show = available.length > 1;
      controller.voiceField.hidden = !show;
      var signature = available.map(voiceKey).join("\n");
      if (select._voiceSignature !== signature) {
        select.innerHTML = "";
        available.forEach(function (voice) {
          var option = document.createElement("option");
          option.value = voiceKey(voice);
          option.textContent = voiceLabel(voice);
          select.appendChild(option);
        });
        select._voiceSignature = signature;
      }
      select.value = current ? voiceKey(current) : "";
      select.disabled = !show;
    });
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
    clearHighlight();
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
    clearHighlight();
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
    utterance.rate = SPEEDS[speed];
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
          if (index >= 0) {
            token.boundaryIndex = Math.min(token.text.length, index);
            token.boundarySeen = true;
            updateHighlight(token);
          }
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
    var voice = token.voice || selectedVoice(voices);
    if (voice) {
      token.voice = voice;
      refreshVoiceControls();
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

  function applyVoiceToActive(token) {
    if (!token || active !== token) return;
    var voices = getVoices();
    var nextVoice = selectedVoice(voices);
    if (token.paused) {
      // Stay paused. Release a native pause so Resume starts with the new voice.
      if (token.nativePaused) {
        token.nativePaused = false;
        clearUtterance(token);
        cancelSpeech();
      }
      token.voice = nextVoice;
      return;
    }
    token.voice = nextVoice;
    restartAt(token, token.boundaryIndex);
  }

  function setSpeed(next, persist) {
    if (!speedName(next) || next === speed) return;
    speed = next;
    if (persist !== false) saveSpeed(speed);
    syncSpeedButtons();
    if (active) applySpeedToActive(active);
  }

  function speak(controller) {
    var map = null;
    if (typeof controller.getTextMap === "function") {
      try {
        map = controller.getTextMap();
      } catch (e) {
        map = null;
      }
    }
    var text = cleanText(map && map.text ? map.text : controller.getText());
    if (!text) return;

    var textMap = map && map.text === text && map.chars && map.chars.length === text.length ? map : null;

    // Starting a new item stops whatever was reading before it.
    halt();

    var token = {
      controller: controller,
      utterance: null,
      text: text,
      textMap: textMap,
      sentences: textMap ? buildSentences(textMap) : [],
      timer: 0,
      voice: null,
      offset: 0,
      boundaryIndex: 0,
      pauseIndex: 0,
      paused: false,
      nativePaused: false,
      boundarySeen: false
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

    var voiceField = document.createElement("label");
    voiceField.className = "listen-voice";
    voiceField.hidden = true;
    voiceField.title = "Reading voice";
    var voiceLabelEl = document.createElement("span");
    voiceLabelEl.className = "listen-voice-label";
    voiceLabelEl.textContent = "Voice";
    var voiceSelectWrap = document.createElement("span");
    voiceSelectWrap.className = "listen-voice-select-wrap";
    var voiceSelect = document.createElement("select");
    voiceSelect.className = "listen-voice-select";
    voiceSelect.setAttribute("aria-label", "Reading voice");
    voiceSelect.title = "Choose a voice on this device";
    voiceSelect.disabled = true;
    voiceSelectWrap.appendChild(voiceSelect);
    voiceField.appendChild(voiceLabelEl);
    voiceField.appendChild(voiceSelectWrap);

    wrap.appendChild(btn);
    wrap.appendChild(pauseBtn);
    wrap.appendChild(speedGroup);
    wrap.appendChild(voiceField);

    var controller = {
      button: btn,
      controls: wrap,
      pauseButton: pauseBtn,
      speedButtons: speedButtons,
      voiceField: voiceField,
      voiceSelect: voiceSelect,
      listenLabel: options.listenLabel || "Listen",
      stopLabel: options.stopLabel || "Stop",
      getText: typeof options.getText === "function" ? options.getText : function () { return ""; },
      getTextMap: typeof options.getTextMap === "function" ? options.getTextMap : null,
      isPlaying: function () {
        return !!(active && active.controller === controller);
      },
      stop: function () {
        if (active && active.controller === controller) halt();
      }
    };

    controllers.push(controller);
    refreshVoiceControls();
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
    voiceSelect.addEventListener("change", function () {
      var key = validVoiceKey(voiceSelect.value);
      if (!key) return;
      voiceChoice = key;
      saveVoice(key);
      refreshVoiceControls();
      if (active) applyVoiceToActive(active);
    });
    return controller;
  }

  loadSpeed();
  loadVoice();
  refreshVoiceControls();

  if (supported && synth) {
    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", refreshVoiceControls);
    } else {
      var earlierVoicesChanged = synth.onvoiceschanged;
      synth.onvoiceschanged = function () {
        if (typeof earlierVoicesChanged === "function") earlierVoicesChanged();
        refreshVoiceControls();
      };
    }
  }

  window.addEventListener("gcc:settingscleared", function () {
    speed = "normal";
    voiceChoice = null;
    syncSpeedButtons();
    refreshVoiceControls();
    // One restart applies both the Normal speed and the default local voice.
    if (active) applyVoiceToActive(active);
  });

  window.addEventListener("storage", function (event) {
    if (event.key === SPEED_KEY || event.key === null) {
      setSpeed(speedName(event.newValue) || "normal", false);
    }
    if (event.key === VOICE_KEY || event.key === null) {
      voiceChoice = event.key === null ? null : validVoiceKey(event.newValue);
      refreshVoiceControls();
      if (active) applyVoiceToActive(active);
    }
  });

  window.GCCReadAloud = {
    supported: supported,
    create: create,
    stop: halt,
    joinSentence: joinSentence,
    mapDom: buildDomMap,
    joinMaps: joinTextMaps
  };

  window.addEventListener("pagehide", halt);
  window.addEventListener("beforeunload", halt);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && active) halt();
  });
})();
