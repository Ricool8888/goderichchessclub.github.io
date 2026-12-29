// Interactive Lichess "Puzzle of the Day" for the home page.
//
// The board can be played with a mouse or touch, or with the keyboard controls
// below it: choose a piece and a target square, or type a move such as "e2 to
// e4". The keyboard status line announces the selected piece and squares.
//
// The puzzle comes from the public Lichess API (no account or key needed) and
// is played on chessground, the same board Lichess uses. chess.js checks that
// moves are legal. Both libraries are served from assets/vendor/ (chessground
// 9.2.1, chess.js 1.4.0), so the board does not depend on a third-party CDN
// being reachable. To update one, replace the file in assets/vendor/ and the
// version in this comment; the chessground stylesheets live there too.
import { Chessground } from "./vendor/chessground.js";
import { Chess } from "./vendor/chess.js";

var API_URL = "https://lichess.org/api/puzzle/daily";
var STREAK_KEY = "gcc-puzzle-streak";
var REPLY_DELAY = 500;   // pause before the opponent's reply (ms)
var WRONG_DELAY = 700;   // how long a wrong move stays on the board (ms)
var PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

var root = document.getElementById("puzzleWidget");
if (root) init(root);

function init(root) {
  var boardEl = root.querySelector(".puzzle-board");
  var statusEl = root.querySelector(".puzzle-status");
  var metaEl = root.querySelector(".puzzle-meta");
  var hintBtn = root.querySelector("[data-puzzle='hint']");
  var solutionBtn = root.querySelector("[data-puzzle='solution']");
  var retryBtn = root.querySelector("[data-puzzle='retry']");
  var soundBtn = root.querySelector("[data-puzzle='sound']");
  var fromSelect = root.querySelector("#puzzlePiece");
  var toSelect = root.querySelector("#puzzleTarget");
  var moveBtn = root.querySelector("#puzzleMoveBtn");
  var typedInput = root.querySelector("#puzzleMoveInput");
  var typedBtn = root.querySelector("#puzzleTypedBtn");
  var keyboardEl = root.querySelector("#puzzleKeyboard");
  var keyboardStatus = root.querySelector("#puzzleKeyboardStatus");

  var puzzle = null;     // { id, fen, lastMove, solution: [uci...], rating }
  var chess = null;
  var cg = null;
  var step = 0;          // index of the next move in puzzle.solution
  var playerColor = "white";
  var busy = false;      // true while a reply/animation is pending
  var picker = null;     // the promotion panel, built the first time it is used
  var coordLayer = null; // perimeter file and rank labels, above the pieces
  var coordOrientation = null; // orientation the labels currently show
  var pendingPromotion = null;  // { orig, dest } waiting for the solver's choice
  var keyboardFocusReturn = null; // keyboard control to return to after controls re-enable
  var isSolved = false;         // true after the puzzle is solved, until Retry
  var moveGeneration = 0;       // invalidates pending move marks when the puzzle restarts
  var soundOn = false;          // sound + phone vibration are off until asked for
  var audioCtx = null;
  var audioMaster = null;
  var streakEl = null;
  var currentStreak = 0;

  // Soft Web Audio tones: no audio files, no network request, no saved setting.
  // Sound and vibration stay off on every visit until the visitor presses the
  // Sound button; the choice is not stored anywhere.
  function prefersReducedMotion() {
    if (window.GCCMotion && window.GCCMotion.reduced) return window.GCCMotion.reduced();
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function ensureAudio() {
    if (!soundOn) return null;
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AudioCtor();
        audioMaster = audioCtx.createGain();
        audioMaster.gain.value = 0.55;
        audioMaster.connect(audioCtx.destination);
      } catch (e) {
        audioCtx = null;
        audioMaster = null;
        return null;
      }
    }
    if (audioCtx.state === "suspended" && audioCtx.resume) {
      try { audioCtx.resume().catch(function () {}); } catch (e) {}
    }
    return audioCtx;
  }

  function tone(freq, delay, duration, type, volume) {
    var ctx = ensureAudio();
    if (!ctx) return;
    var start = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(audioMaster || ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function vibrate(pattern) {
    if (!soundOn || prefersReducedMotion()) return;
    if (!navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (e) {}
  }

  function playMoveSound(isCapture) {
    if (!soundOn) return;
    vibrate(isCapture ? [14, 22, 10] : 10);
    if (!ensureAudio()) return;
    if (isCapture) {
      tone(150, 0, 0.09, "triangle", 0.09);
      tone(105, 0.035, 0.12, "sine", 0.06);
    } else {
      tone(220, 0, 0.055, "triangle", 0.06);
      tone(360, 0.005, 0.035, "sine", 0.03);
    }
  }

  function playSolvedSound() {
    if (!soundOn) return;
    vibrate([16, 35, 16]);
    if (!ensureAudio()) return;
    [523.25, 659.25, 783.99].forEach(function (freq, i) {
      tone(freq, 0.1 + i * 0.11, 0.32, "sine", 0.06);
    });
  }

  function updateSoundButton() {
    if (!soundBtn) return;
    soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
    soundBtn.textContent = soundOn ? "Sound: On" : "Sound: Off";
  }

  // ---- Daily puzzle streak ----
  // Saved only in this browser (localStorage): the local day of the last
  // solved puzzle, that puzzle's Lichess id, and the current streak. No
  // account or server is involved. Days are counted in the visitor's local
  // calendar.
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  function localDayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function isActiveGap(gap) {
    return gap === 0 || gap === 1;
  }

  function parseDayKey(key) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
    if (!match) return null;
    var date = new Date(+match[1], +match[2] - 1, +match[3]);
    if (date.getFullYear() !== +match[1] || date.getMonth() !== +match[2] - 1 || date.getDate() !== +match[3]) {
      return null;
    }
    return date;
  }

  function daysBetween(fromKey, toKey) {
    var from = parseDayKey(fromKey);
    var to = parseDayKey(toKey);
    if (!from || !to) return null;
    var fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    var toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((toUtc - fromUtc) / 86400000);
  }

  function readStreak() {
    try {
      var raw = window.localStorage.getItem(STREAK_KEY);
      if (!raw) return null;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return null;
      var count = Math.floor(Number(saved.streak));
      if (!isFinite(count) || count < 1) return null;
      if (typeof saved.puzzleId !== "string" || !saved.puzzleId) return null;
      if (!parseDayKey(saved.date)) return null;
      return { date: saved.date, puzzleId: saved.puzzleId, streak: count };
    } catch (e) {
      return null;
    }
  }

  function writeStreak(saved) {
    try {
      window.localStorage.setItem(STREAK_KEY, JSON.stringify(saved));
    } catch (e) { /* storage unavailable: the streak still shows for this visit */ }
  }

  function activeStreak(saved) {
    if (!saved) return 0;
    // A saved streak stays alive on the day it was solved and the next day.
    // A longer gap means a day was missed, so the streak starts again at 1.
    return isActiveGap(daysBetween(saved.date, localDayKey())) ? saved.streak : 0;
  }

  function recordSolved(puzzleId) {
    var today = localDayKey();
    var saved = readStreak();
    if (saved && saved.puzzleId === puzzleId) {
      if (isActiveGap(daysBetween(saved.date, today))) {
        currentStreak = saved.streak;
        return currentStreak;
      }
      // The same puzzle should not count twice after a gap in visiting.
      saved = null;
    }
    // Gap 0 covers a daily puzzle that changed within the same local day.
    var next = saved && isActiveGap(daysBetween(saved.date, today)) ? saved.streak + 1 : 1;
    writeStreak({ date: today, puzzleId: puzzleId, streak: next });
    currentStreak = next;
    return currentStreak;
  }

  function renderStreak() {
    if (!streakEl) return;
    streakEl.textContent = "Puzzle streak: " + currentStreak + (currentStreak === 1 ? " day" : " days");
  }

  function initStreak() {
    // The streak sits inside the existing rating line, so the puzzle card
    // keeps its layout and the page markup stays unchanged.
    if (!metaEl) return;
    metaEl.innerHTML =
      'Rated ' + puzzle.rating + ' &middot; ' +
      '<span class="puzzle-streak"></span>' +
      ' &middot; <a href="https://lichess.org/training/' +
      encodeURIComponent(puzzle.id) + '" target="_blank" rel="noopener noreferrer">View on Lichess</a>';
    streakEl = metaEl.querySelector(".puzzle-streak");
    currentStreak = activeStreak(readStreak());
    renderStreak();
  }

  function toggleSound() {
    soundOn = !soundOn;
    updateSoundButton();
    if (soundOn) {
      ensureAudio();
      playMoveSound(false);
    } else {
      if (navigator.vibrate) { try { navigator.vibrate(0); } catch (e) {} }
      if (audioCtx && audioCtx.suspend) {
        try { audioCtx.suspend().catch(function () {}); } catch (e) {}
      }
    }
  }

  // Clear saved settings in the footer removes gcc-puzzle-streak. Reset the
  // streak shown in the rating line, and drop the old "N days in a row" line
  // if the puzzle is already solved so it does not contradict the reset streak.
  window.addEventListener("gcc:settingscleared", function () {
    currentStreak = 0;
    renderStreak();
    if (isSolved) setStatus("Puzzle solved! Come back tomorrow for a new one.", "good");
  });

  fetch(API_URL, { headers: { Accept: "application/json" } })
    .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
    .then(function (data) {
      puzzle = {
        id: data.puzzle.id,
        fen: data.puzzle.fen,
        lastMove: data.puzzle.lastMove,
        solution: data.puzzle.solution,
        rating: data.puzzle.rating
      };
      initStreak();
      start();
      hintBtn.addEventListener("click", showHint);
      solutionBtn.addEventListener("click", showSolution);
      retryBtn.addEventListener("click", start);
      if (soundBtn) soundBtn.addEventListener("click", toggleSound);
      setupKeyboard();
      updateSoundButton();
      root.classList.add("is-ready");
      // puzzle-loader.js watches for this so it stops waiting and never
      // replaces a working board with its "didn't load" message.
      document.dispatchEvent(new Event("puzzle:ready"));
    })
    .catch(function () {
      setStatus(
        'Couldn’t load today’s puzzle. Try it on <a href="https://lichess.org/training" ' +
        'target="_blank" rel="noopener noreferrer">Lichess</a> instead.', "error", true);
      document.dispatchEvent(new Event("puzzle:failed"));
    });

  function start() {
    chess = new Chess(puzzle.fen);
    step = 0;
    moveGeneration += 1;
    busy = false;
    pendingPromotion = null;
    keyboardFocusReturn = null;
    isSolved = false;
    if (typedInput) typedInput.value = "";
    setKeyboardMessage("");
    hidePicker();
    playerColor = chess.turn() === "w" ? "white" : "black";

    var config = boardConfig();
    config.orientation = playerColor;
    config.lastMove = uciSquares(puzzle.lastMove);
    if (cg) cg.set(config); else cg = Chessground(boardEl, config);
    if (!coordLayer) setupCoordinates();
    renderCoordinates();

    hintBtn.disabled = false;
    solutionBtn.disabled = false;
    setStatus(capitalize(playerColor) + " to move — find the best move.");
    syncKeyboardMoves();
  }

  // Board state derived from the current chess.js position.
  function boardConfig() {
    var color = chess.turn() === "w" ? "white" : "black";
    var playing = !busy && step < puzzle.solution.length && color === playerColor;
    return {
      fen: chess.fen(),
      turnColor: color,
      check: chess.inCheck() ? color : false,
      coordinates: false,
      animation: { enabled: true, duration: 200 },
      highlight: { lastMove: true, check: true },
      premovable: { enabled: false },
      drawable: { enabled: true, autoShapes: [] },
      movable: {
        free: false,
        color: playing ? playerColor : undefined,
        dests: playing ? legalDests() : new Map(),
        showDests: true,
        events: { after: onUserMove }
      }
    };
  }

  // Perimeter coordinates: files a-h along the bottom row and ranks up the
  // right-hand file (8 down to 2 on a white-oriented board). The corner
  // square shows only its file letter, so no square has both a letter and a
  // number; the corner rank is left out. The layer goes inside chessground's
  // cg-container so it shares the board's isolated stacking context, sits
  // above the pieces and a dragged piece, and stays under the promotion
  // picker.
  function setupCoordinates() {
    var container = boardEl.querySelector("cg-container");
    if (!container) return;
    coordLayer = document.createElement("div");
    coordLayer.className = "puzzle-coords";
    coordLayer.setAttribute("aria-hidden", "true");
    for (var col = 0; col < 8; col++) {
      coordLayer.appendChild(coordSpan("puzzle-coord-file", "--col", col));
    }
    for (var row = 0; row < 7; row++) {
      coordLayer.appendChild(coordSpan("puzzle-coord-rank", "--row", row));
    }
    container.appendChild(coordLayer);
  }

  function coordSpan(className, property, value) {
    var el = document.createElement("span");
    el.className = "puzzle-coord " + className;
    el.style.setProperty(property, String(value));
    return el;
  }

  function renderCoordinates() {
    if (!coordLayer || coordOrientation === playerColor) return;
    coordOrientation = playerColor;
    var black = playerColor === "black";
    var files = "abcdefgh";
    var fileEls = coordLayer.querySelectorAll(".puzzle-coord-file");
    for (var col = 0; col < fileEls.length; col++) {
      fileEls[col].textContent = black ? files.charAt(7 - col) : files.charAt(col);
    }
    var rankEls = coordLayer.querySelectorAll(".puzzle-coord-rank");
    for (var row = 0; row < rankEls.length; row++) {
      rankEls[row].textContent = String(black ? row + 1 : 8 - row);
    }
  }

  function legalDests() {
    var dests = new Map();
    chess.moves({ verbose: true }).forEach(function (m) {
      if (!dests.has(m.from)) dests.set(m.from, []);
      dests.get(m.from).push(m.to);
    });
    return dests;
  }

  function allLegalMoves() {
    return chess ? chess.moves({ verbose: true }) : [];
  }

  function canPlayerMove() {
    if (!chess || !puzzle || busy || step >= puzzle.solution.length) return false;
    return chess.turn() === (playerColor === "white" ? "w" : "b");
  }

  function legalMovesFor(from, to) {
    return allLegalMoves().filter(function (m) {
      return m.from === from && m.to === to;
    });
  }

  function pieceLabel(from) {
    var piece = chess && chess.get(from);
    if (!piece) return "Piece on " + from;
    return (piece.color === "w" ? "White " : "Black ") + PIECE_NAMES[piece.type] + " on " + from;
  }

  function describeMove(from, to) {
    var piece = chess && chess.get(from);
    if (!piece) return "Move from " + from + " to " + to + ".";
    return (piece.color === "w" ? "White " : "Black ") + PIECE_NAMES[piece.type] +
      " from " + from + " to " + to + ".";
  }

  function targetLabel(move) {
    var label = move.to;
    if (move.captured) label += " (captures " + PIECE_NAMES[move.captured] + ")";
    if (isPromotion(move.from, move.to)) label += " (promotion)";
    return label;
  }

  function setKeyboardMessage(text, isError) {
    if (keyboardStatus) {
      keyboardStatus.textContent = text || "";
      keyboardStatus.classList.toggle("is-error", !!isError && !!text);
    }
    if (typedInput) {
      if (isError) typedInput.setAttribute("aria-invalid", "true");
      else typedInput.removeAttribute("aria-invalid");
    }
  }

  function addKeyboardOption(select, value, label, disabled) {
    var option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    if (disabled) option.disabled = true;
    select.appendChild(option);
  }

  // Remember the keyboard control that had focus just before the lists are
  // disabled, so focus can return there after an opponent reply or rollback.
  function rememberKeyboardFocus() {
    var active = document.activeElement;
    if (active && keyboardEl && keyboardEl.contains(active) && !active.disabled) {
      keyboardFocusReturn = active;
    }
  }

  // Focus the first usable control in the move form, or Retry after a solve.
  function focusFallbackControl() {
    var candidates = [fromSelect, typedInput, retryBtn];
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el && el.isConnected && !el.disabled && el.getClientRects().length) {
        try { el.focus({ preventScroll: true }); return; } catch (e) {}
      }
    }
  }

  function restoreKeyboardFocus() {
    var target = keyboardFocusReturn;
    keyboardFocusReturn = null;
    if (!target) return;
    // Do not move focus back if the visitor already moved to another visible
    // control (for example in the footer) while the puzzle was waiting.
    var active = document.activeElement;
    if (active && active !== target && active !== document.body &&
        active !== document.documentElement && !active.disabled &&
        active.getClientRects().length) return;
    if (target.isConnected && !target.disabled && target.getClientRects().length) {
      try { target.focus({ preventScroll: true }); return; } catch (e) {}
    }
    focusFallbackControl();
  }

  // Rebuild the keyboard piece and target lists for the current position.
  // The controls are disabled during an opponent reply, a promotion choice, a
  // wrong-move rollback, or the solution.
  function syncKeyboardMoves() {
    if (!fromSelect || !toSelect || !moveBtn || !typedInput || !typedBtn) return;
    fromSelect.innerHTML = "";
    toSelect.innerHTML = "";

    if (!canPlayerMove()) {
      rememberKeyboardFocus();
      addKeyboardOption(fromSelect, "", "No moves available", true);
      addKeyboardOption(toSelect, "", "No moves available", true);
      fromSelect.disabled = true;
      toSelect.disabled = true;
      moveBtn.disabled = true;
      typedInput.disabled = true;
      typedBtn.disabled = true;
      return;
    }

    var fromSquares = [];
    var seen = {};
    allLegalMoves().forEach(function (m) {
      if (seen[m.from]) return;
      seen[m.from] = true;
      fromSquares.push(m.from);
    });
    fromSquares.sort();

    addKeyboardOption(fromSelect, "", "Choose a piece", true);
    fromSquares.forEach(function (from) {
      addKeyboardOption(fromSelect, from, pieceLabel(from), false);
    });
    addKeyboardOption(toSelect, "", "Choose a square", true);

    fromSelect.value = "";
    toSelect.value = "";
    fromSelect.disabled = false;
    toSelect.disabled = true;
    moveBtn.disabled = true;
    typedInput.disabled = false;
    typedBtn.disabled = false;
  }

  function buildTargetOptions(from) {
    toSelect.innerHTML = "";
    var dests = [];
    var seen = {};
    allLegalMoves().forEach(function (m) {
      if (m.from !== from || seen[m.to]) return;
      seen[m.to] = true;
      dests.push(m);
    });
    dests.sort(function (a, b) {
      return a.to < b.to ? -1 : a.to > b.to ? 1 : 0;
    });
    addKeyboardOption(toSelect, "", "Choose a square", true);
    dests.forEach(function (m) {
      addKeyboardOption(toSelect, m.to, targetLabel(m), false);
    });
    toSelect.value = "";
    toSelect.disabled = !dests.length;
  }

  // Accept "e2 to e4", "e2 e4", "e2-e4", "e2e4", and an optional promotion
  // piece ("e7 to e8 queen", "e7e8q").
  function parseKeyboardMove(raw) {
    var text = String(raw || "").trim().toLowerCase().replace(/[–—]/g, "-");
    text = text.replace(/\s+to\s+/g, " ").replace(/[-\s]+/g, " ");
    var match = text.match(/^([a-h][1-8]) ?([a-h][1-8])(?: ?=? ?(queen|rook|bishop|knight|q|r|b|n))?$/);
    if (!match) return null;
    var promotion = match[3] || null;
    if (promotion && promotion.length > 1) {
      promotion = promotion === "knight" ? "n" : promotion.charAt(0);
    }
    return {
      from: match[1],
      to: match[2],
      promotion: promotion
    };
  }

  function setupKeyboard() {
    if (!fromSelect || !toSelect || !moveBtn || !typedInput || !typedBtn) return;

    fromSelect.addEventListener("change", function () {
      var from = fromSelect.value;
      buildTargetOptions(from);
      moveBtn.disabled = true;
      if (from) setKeyboardMessage(pieceLabel(from) + " selected. Choose a target square.");
      else setKeyboardMessage("");
    });

    toSelect.addEventListener("change", function () {
      var from = fromSelect.value;
      var to = toSelect.value;
      moveBtn.disabled = !(from && to);
      if (from && to) setKeyboardMessage(describeMove(from, to));
      else if (from) setKeyboardMessage(pieceLabel(from) + " selected. Choose a target square.");
    });

    moveBtn.addEventListener("click", playSelectedMove);
    typedBtn.addEventListener("click", playTypedMove);
    typedInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        playTypedMove();
      }
    });
    typedInput.addEventListener("input", function () {
      typedInput.removeAttribute("aria-invalid");
      if (keyboardStatus && keyboardStatus.classList.contains("is-error")) {
        keyboardStatus.textContent = "";
        keyboardStatus.classList.remove("is-error");
      }
    });
  }

  function playSelectedMove() {
    if (!canPlayerMove()) {
      setKeyboardMessage("Wait for your turn.", true);
      return;
    }
    var from = fromSelect.value;
    var to = toSelect.value;
    if (!from || !to) {
      setKeyboardMessage("Choose a piece and a target square first.", true);
      return;
    }
    if (!legalMovesFor(from, to).length) {
      setKeyboardMessage("That move is not legal. Choose again.", true);
      syncKeyboardMoves();
      return;
    }
    if (isPromotion(from, to)) {
      openPromotion(from, to);
      return;
    }
    applyUserMove(from, to, null);
  }

  function playTypedMove() {
    if (!canPlayerMove()) {
      setKeyboardMessage("Wait for your turn.", true);
      return;
    }
    var parsed = parseKeyboardMove(typedInput.value);
    if (!parsed) {
      setKeyboardMessage("Type two squares, like e2 to e4.", true);
      try { typedInput.focus(); } catch (e) {}
      return;
    }
    var legal = legalMovesFor(parsed.from, parsed.to);
    if (!legal.length) {
      setKeyboardMessage("That move is not legal. Try again.", true);
      try { typedInput.focus(); } catch (e) {}
      return;
    }
    if (isPromotion(parsed.from, parsed.to)) {
      if (parsed.promotion) {
        var hasPromotion = legal.some(function (m) {
          return m.promotion === parsed.promotion;
        });
        if (!hasPromotion) {
          setKeyboardMessage("That move is not legal. Try again.", true);
          try { typedInput.focus(); } catch (e) {}
          return;
        }
        applyUserMove(parsed.from, parsed.to, parsed.promotion);
      } else {
        openPromotion(parsed.from, parsed.to);
      }
      return;
    }
    if (parsed.promotion) {
      setKeyboardMessage("That move is not legal. Try again.", true);
      try { typedInput.focus(); } catch (e) {}
      return;
    }
    applyUserMove(parsed.from, parsed.to, null);
  }

  function onUserMove(orig, dest) {
    if (isPromotion(orig, dest)) {
      openPromotion(orig, dest);
      return;
    }

    applyUserMove(orig, dest, null);
  }

  // Ask which piece a pawn becomes. Board moves have already drawn the pawn on
  // the far rank; refresh() puts it back for a keyboard move.
  function openPromotion(orig, dest) {
    setKeyboardMessage(describeMove(orig, dest));
    pendingPromotion = { orig: orig, dest: dest };
    busy = true;
    refresh(step === 0 ? puzzle.lastMove : puzzle.solution[step - 1]);
    setStatus("Choose a piece to promote to.");
    showPicker();
  }

  // True when a pawn is moving to the far rank, where chess.js will not take
  // the move until it knows which piece the pawn becomes.
  function isPromotion(orig, dest) {
    var piece = chess.get(orig);
    if (!piece || piece.type !== "p") return false;
    var rank = dest.charAt(1);
    return (piece.color === "w" && rank === "8") || (piece.color === "b" && rank === "1");
  }

  // Chessground keeps the square key on each square element. These extra
  // classes mark where a move started and ended, and flash a short green or
  // red cue over both squares after the solver moves.
  function squareFor(key) {
    var squares = boardEl.querySelectorAll("cg-board square");
    for (var i = 0; i < squares.length; i++) {
      if (squares[i].cgKey === key) return squares[i];
    }
    return null;
  }

  function flashSquare(el, cueClass) {
    if (!el) return;
    window.clearTimeout(el._puzzleCueTimer);
    el.classList.remove("puzzle-cue-good", "puzzle-cue-bad");
    void el.offsetWidth;
    el.classList.add(cueClass);
    el._puzzleCueTimer = window.setTimeout(function () {
      el.classList.remove("puzzle-cue-good", "puzzle-cue-bad");
    }, 650);
  }

  function markMove(orig, dest, tone) {
    // Chessground draws on the next animation frame and animates a moved
    // piece for 200 ms. Wait for that to finish, so the square classes are
    // not overwritten by the board redraw.
    var generation = moveGeneration;
    window.setTimeout(function () {
      if (generation !== moveGeneration) return;
      var from = squareFor(orig);
      var to = squareFor(dest);
      if (from) from.classList.add("puzzle-mark-start");
      if (to) to.classList.add("puzzle-mark-end");
      var cue = tone === "good" ? "puzzle-cue-good" : "puzzle-cue-bad";
      flashSquare(from, cue);
      flashSquare(to, cue);
    }, 230);
  }

  function applyUserMove(orig, dest, promotion) {
    var expected = puzzle.solution[step];
    var description = describeMove(orig, dest);
    var move = chess.move({ from: orig, to: dest, promotion: promotion || undefined });
    if (!move) return;
    if (typedInput) {
      typedInput.value = "";
      typedInput.removeAttribute("aria-invalid");
    }
    setKeyboardMessage(description);
    var uci = move.from + move.to + (move.promotion || "");
    playMoveSound(!!move.captured);

    // Like Lichess, any move that delivers checkmate counts as solving it.
    if (uci === expected || chess.isCheckmate()) {
      step++;
      if (chess.isCheckmate() || step >= puzzle.solution.length) {
        solved();
        markMove(orig, dest, "good");
        return;
      }
      setStatus("Best move! Keep going…", "good");
      busy = true;
      refresh(uci);
      markMove(orig, dest, "good");
      setTimeout(playReply, REPLY_DELAY);
      return;
    }

    setStatus("Not the move — try again.", "bad");
    busy = true;
    refresh(uci);
    markMove(orig, dest, "bad");
    setTimeout(function () {
      chess.undo();
      busy = false;
      refresh(step === 0 ? puzzle.lastMove : puzzle.solution[step - 1]);
      restoreKeyboardFocus();
    }, WRONG_DELAY);
  }

  // The four pieces a pawn may become, with the glyph for each colour. The
  // panel is built here rather than in index.html so the page keeps its
  // designed markup, and it is positioned over the board by the stylesheet.
  var PROMOTION_PIECES = [
    { piece: "q", name: "Queen", white: "\u2655", black: "\u265B" },
    { piece: "r", name: "Rook", white: "\u2656", black: "\u265C" },
    { piece: "b", name: "Bishop", white: "\u2657", black: "\u265D" },
    { piece: "n", name: "Knight", white: "\u2658", black: "\u265E" }
  ];

  function buildPicker() {
    var overlay = document.createElement("div");
    overlay.className = "puzzle-promotion";
    overlay.hidden = true;

    var panel = document.createElement("div");
    panel.className = "puzzle-promotion-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Choose a piece to promote to");

    var title = document.createElement("p");
    title.className = "puzzle-promotion-title";
    title.textContent = "Promote to";
    panel.appendChild(title);

    var options = document.createElement("div");
    options.className = "puzzle-promotion-options";
    PROMOTION_PIECES.forEach(function (option) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "puzzle-promotion-btn";
      btn.setAttribute("data-promotion", option.piece);
      btn.setAttribute("aria-label", option.name);
      btn.title = option.name;
      options.appendChild(btn);
    });
    panel.appendChild(options);

    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "puzzle-promotion-cancel";
    cancel.textContent = "Cancel";
    panel.appendChild(cancel);

    overlay.appendChild(panel);
    boardEl.parentNode.appendChild(overlay);

    options.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-promotion]");
      if (btn) choosePromotion(btn.getAttribute("data-promotion"));
    });
    cancel.addEventListener("click", cancelPromotion);
    overlay.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { event.preventDefault(); cancelPromotion(); }
    });

    return overlay;
  }

  function showPicker() {
    if (!picker) picker = buildPicker();
    var white = playerColor === "white";
    PROMOTION_PIECES.forEach(function (option) {
      var btn = picker.querySelector('[data-promotion="' + option.piece + '"]');
      if (btn) btn.textContent = white ? option.white : option.black;
    });
    picker.hidden = false;
    var first = picker.querySelector("[data-promotion]");
    if (first) first.focus();
  }

  function hidePicker() {
    if (picker) picker.hidden = true;
  }

  function choosePromotion(piece) {
    if (!pendingPromotion) return;
    var pending = pendingPromotion;
    pendingPromotion = null;
    hidePicker();
    applyUserMove(pending.orig, pending.dest, piece);
  }

  function cancelPromotion() {
    if (!pendingPromotion) return;
    pendingPromotion = null;
    hidePicker();
    busy = false;
    refresh(step === 0 ? puzzle.lastMove : puzzle.solution[step - 1]);
    setStatus(capitalize(playerColor) + " to move — find the best move.");
    restoreKeyboardFocus();
  }

  function playReply() {
    var uci = puzzle.solution[step];
    playUci(uci);
    step++;
    busy = false;
    refresh(uci);
    if (step >= puzzle.solution.length) solved();
    else restoreKeyboardFocus();
  }

  function showHint() {
    if (busy || step >= puzzle.solution.length) return;
    var from = puzzle.solution[step].slice(0, 2);
    var piece = chess.get(from);
    cg.set({ drawable: { autoShapes: [{ orig: from, brush: "green" }] } });
    setStatus("Hint: move the " + (piece ? PIECE_NAMES[piece.type] : "piece") + " on " + from + ".");
  }

  // Plays the remaining solution moves one at a time.
  function showSolution() {
    if (busy || step >= puzzle.solution.length) return;
    busy = true;
    hintBtn.disabled = true;
    solutionBtn.disabled = true;
    setStatus("Showing the solution…");
    (function next() {
      if (step >= puzzle.solution.length) {
        busy = false;
        refresh(puzzle.solution[step - 1]);
        setStatus("That’s the solution. Press Retry to try it yourself.");
        return;
      }
      var uci = puzzle.solution[step];
      playUci(uci);
      step++;
      refresh(uci);
      setTimeout(next, REPLY_DELAY + 200);
    })();
  }

  function solved() {
    busy = false;
    isSolved = true;
    refresh(puzzle.solution[puzzle.solution.length - 1]);
    hintBtn.disabled = true;
    solutionBtn.disabled = true;
    var count = recordSolved(puzzle.id);
    renderStreak();
    setStatus("Puzzle solved! That's " + count + (count === 1 ? " day" : " days") + " in a row. Come back tomorrow for a new one.", "good");
    playSolvedSound();
    restoreKeyboardFocus();
  }

  function playUci(uci) {
    var move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.charAt(4) || undefined });
    playMoveSound(!!(move && move.captured));
  }

  function refresh(lastUci) {
    var config = boardConfig();
    if (lastUci) config.lastMove = uciSquares(lastUci);
    cg.set(config);
    syncKeyboardMoves();
  }

  function setStatus(text, tone, isHtml) {
    if (isHtml) statusEl.innerHTML = text; else statusEl.textContent = text;
    statusEl.className = "puzzle-status" + (tone ? " is-" + tone : "");
  }
}

function uciSquares(uci) {
  return uci ? [uci.slice(0, 2), uci.slice(2, 4)] : undefined;
}

function capitalize(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
