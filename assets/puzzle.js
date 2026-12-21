// Interactive Lichess "Puzzle of the Day" for the home page.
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

  var puzzle = null;     // { id, fen, lastMove, solution: [uci...], rating }
  var chess = null;
  var cg = null;
  var step = 0;          // index of the next move in puzzle.solution
  var playerColor = "white";
  var busy = false;      // true while a reply/animation is pending
  var picker = null;     // the promotion panel, built the first time it is used
  var pendingPromotion = null;  // { orig, dest } waiting for the solver's choice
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
    hidePicker();
    playerColor = chess.turn() === "w" ? "white" : "black";

    var config = boardConfig();
    config.orientation = playerColor;
    config.lastMove = uciSquares(puzzle.lastMove);
    if (cg) cg.set(config); else cg = Chessground(boardEl, config);

    hintBtn.disabled = false;
    solutionBtn.disabled = false;
    setStatus(capitalize(playerColor) + " to move — find the best move.");
  }

  // Board state derived from the current chess.js position.
  function boardConfig() {
    var color = chess.turn() === "w" ? "white" : "black";
    var playing = !busy && step < puzzle.solution.length && color === playerColor;
    return {
      fen: chess.fen(),
      turnColor: color,
      check: chess.inCheck() ? color : false,
      coordinates: true,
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

  function legalDests() {
    var dests = new Map();
    chess.moves({ verbose: true }).forEach(function (m) {
      if (!dests.has(m.from)) dests.set(m.from, []);
      dests.get(m.from).push(m.to);
    });
    return dests;
  }

  function onUserMove(orig, dest) {
    if (isPromotion(orig, dest)) {
      // chessground has already drawn the pawn on the far rank. Put it back and
      // ask which piece it becomes, the way Lichess does - the solver may want
      // a knight, and the puzzle may expect one.
      pendingPromotion = { orig: orig, dest: dest };
      busy = true;
      refresh(step === 0 ? puzzle.lastMove : puzzle.solution[step - 1]);
      setStatus("Choose a piece to promote to.");
      showPicker();
      return;
    }

    applyUserMove(orig, dest, null);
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
    var move = chess.move({ from: orig, to: dest, promotion: promotion || undefined });
    if (!move) return;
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
  }

  function playReply() {
    var uci = puzzle.solution[step];
    playUci(uci);
    step++;
    busy = false;
    refresh(uci);
    if (step >= puzzle.solution.length) solved();
  }

  function showHint() {
    if (busy || step >= puzzle.solution.length) return;
    var from = puzzle.solution[step].slice(0, 2);
    cg.set({ drawable: { autoShapes: [{ orig: from, brush: "green" }] } });
    setStatus("Hint: move the highlighted piece.");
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
    refresh(puzzle.solution[puzzle.solution.length - 1]);
    hintBtn.disabled = true;
    solutionBtn.disabled = true;
    var count = recordSolved(puzzle.id);
    renderStreak();
    setStatus("Puzzle solved! That's " + count + (count === 1 ? " day" : " days") + " in a row. Come back tomorrow for a new one.", "good");
    playSolvedSound();
  }

  function playUci(uci) {
    var move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.charAt(4) || undefined });
    playMoveSound(!!(move && move.captured));
  }

  function refresh(lastUci) {
    var config = boardConfig();
    if (lastUci) config.lastMove = uciSquares(lastUci);
    cg.set(config);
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
