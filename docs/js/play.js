import { Chess } from "../chess.js";
import { timeOf } from "../clock.js";
import { drawn, make, openBoard, pieceImage } from "./board.js";
import { LEVELS, choose, openEngine, positionOf, share } from "./engine.js";
import { riseIn, wake } from "./motion.js";
import { NAMES, SIDES, clockText, evalText, joined, lineOf, moveSaid, other, resultOf } from "./words.js";

const $ = (id) => document.getElementById(id);
const FILE = "rafflesia.js", PAUSE = 500, REVIEW = 150, DEEP = 1000, LINE = 6, WIDE = 100, HIGH = 40;
const CONTROLS = ["", "3+2", "5+3", "10+5"];
const MARKS = [{ name: "blunder", sign: "??", least: 15 }, { name: "mistake", sign: "?", least: 10 }, { name: "inaccuracy", sign: "?!", least: 5 }];
const WARN = [60000, 30000, 10000], HIDDEN = ["undo", "resign", "engine", "leave", "copy"];
const engine = openEngine(FILE);
const view = { flip: false, engine: true };
const ROWS = [$("top"), $("bottom")], card = $("over");
const button = (name) => document.querySelector(`[data-do="${name}"]`);
let bestSaid = "", game = { c: new Chess(), you: "w", level: LEVELS[1], at: 0, from: "", evals: [], off: true };

function say(text) {
  $("said").textContent = "";
  setTimeout(() => { $("said").textContent = text; }, 60);
}

function openClock(text) {
  if (!text) return null;
  const [minutes, seconds] = text.split("+").map(Number), more = seconds * 1000, left = { w: minutes * 60000, b: minutes * 60000 };
  let side = null, since = 0, paused = false;
  const leftOf = (s) => left[s] - (s === side && !paused ? performance.now() - since : 0);
  const settle = () => { if (side && !paused) { left[side] = leftOf(side); since = performance.now(); } };
  return {
    text, more, left: leftOf, running: () => side, told: new Set(),
    moved(s) { if (side === s) { settle(); left[s] += more; } side = other(s); since = performance.now(); },
    stop() { settle(); side = null; },
    pause() { settle(); paused = true; },
    resume() { paused = false; since = performance.now(); },
  };
}

const played = () => game.c.history({ verbose: true });
const trail = () => (game.line ? { ...game.line, moves: game.line.c.history({ verbose: true }) } : { c: game.c, at: game.at, first: 0, evals: game.evals, moves: played() });
const positionAt = (moves, at) => new Chess(at ? moves[at - 1].after : undefined);
const replay = (moves) => { const c = new Chess(); moves.forEach((m) => c.move(m.lan)); return c; };
const over = () => resultOf(game);
const playing = () => !game.off && !game.failed && !over();
const yours = () => playing() && game.c.turn() === game.you;
const judged = () => view.engine && !!over();
const hand = () => { const { c, moves, at } = trail(); return over() ? positionAt(moves, at) : c; };

function status() {
  if (game.failed) return "The engine could not be loaded. Reload the page to try again.";
  if (game.off) return "Choose a colour, a level and a clock, then start a game.";
  const end = over();
  if (end) return end;
  if (!yours()) return "Rafflesia is thinking.";
  return joined(" ", [!played().length && `You play ${SIDES[game.you]}.`, game.c.inCheck() && "Check!", "Your move."]);
}

function markOf(moves, i, evals) {
  const before = evals[i - 1], after = evals[i];
  if (!view.engine || !before || !after || before.line?.[0] === moves[i - 1].lan) return null;
  const drop = (share(before) - share(after)) * (moves[i - 1].color === "w" ? 1 : -1);
  return MARKS.find((m) => drop >= m.least) || null;
}

const said = (moves, i, evals) => joined(", ", [moveSaid(moves[i - 1]), markOf(moves, i, evals)?.name]);
const lineEnd = () => resultOf({ ...game.line, you: game.you });
const flipped = () => view.flip !== (game.you === "b");

function drawPlayers() {
  const k = game.clock;
  for (const [box, color] of [["top", other(game.you)], ["bottom", game.you]]) {
    $(box).replaceChildren(make("span", { className: `dot ${color}` }), make("span", { textContent: color === game.you ? "You" : `Rafflesia, ${game.level.name.toLowerCase()}` }));
    if (k) {
      const time = make("span", { className: "time" });
      time.dataset.side = color;
      $(box).append(time);
    }
  }
}

function drawClocks() {
  const k = game.clock;
  for (const time of document.querySelectorAll(".time")) {
    const left = k.left(time.dataset.side);
    time.textContent = clockText(left);
    time.classList.toggle("run", k.running() === time.dataset.side);
    time.classList.toggle("low", left < 10000);
  }
}

function drawMoves(moves) {
  const list = $("moves"), inside = list.contains(document.activeElement), { evals } = game;
  list.replaceChildren();
  moves.forEach((m, i) => {
    if (i % 2 === 0) list.append(make("li"));
    const mark = markOf(moves, i + 1, evals), b = make("button", { type: "button", className: mark?.name || "" });
    b.dataset.san = m.san + (mark?.sign || "");
    b.tabIndex = i + 1 === Math.max(1, game.at) ? 0 : -1;
    b.setAttribute("aria-label", said(moves, i + 1, evals));
    if (i + 1 === game.at && !game.line) b.setAttribute("aria-current", "true");
    b.addEventListener("click", () => show(i + 1));
    list.lastChild.append(b);
  });
  if (inside) list.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  const now = list.querySelector("[aria-current]")?.getBoundingClientRect(), box = list.getBoundingClientRect();
  if (now) list.scrollTop += Math.min(0, now.top - box.top) + Math.max(0, now.bottom - box.bottom);
}

function drawGraph() {
  const moves = played(), { evals } = game, x = (i) => (i / Math.max(1, moves.length)) * WIDE, y = (ev) => HIGH - (share(ev) * HIGH) / 100;
  const svg = drawn("svg", { viewBox: `0 0 ${WIDE} ${HIGH}`, preserveAspectRatio: "none", "aria-hidden": "true" });
  if (evals.length) drawn("polygon", { points: [`0,${HIGH}`, ...evals.map((ev, i) => `${x(i)},${y(ev)}`), `${x(evals.length - 1)},${HIGH}`].join(" ") }, svg);
  const upright = (i, name) => drawn("line", { class: name, x1: x(i), x2: x(i), y1: 0, y2: HIGH }, svg);
  drawn("line", { class: "even", x1: 0, x2: WIDE, y1: HIGH / 2, y2: HIGH / 2 }, svg);
  moves.forEach((_, i) => { const mark = markOf(moves, i + 1, evals); if (mark) upright(i + 1, mark.name); });
  upright(game.line ? game.line.first : game.at, "at");
  $("graph").replaceChildren(svg);
}

function drawReview() {
  const { evals, at, moves } = trail(), ev = judged() && evals[at];
  $("review").hidden = !judged();
  $("bar").hidden = !ev;
  $("best").textContent = bestSaid = "";
  if (!judged()) return;
  drawGraph();
  const end = at === moves.length && (game.line ? lineEnd() : over());
  $("value").textContent = ev ? end || evalText(ev) : evals.failed ? "The evaluation failed." : "Rafflesia is evaluating the game.";
  if (!ev) return;
  $("bar").firstChild.style.setProperty("height", `${share(ev)}%`);
  const c = positionAt(moves, at), line = (ev.line || []).slice(0, LINE).map((lan) => c.move(lan));
  if (line.length) $("best").textContent = `Best: ${lineOf(line, at)}`;
  bestSaid = line.length ? `Best move: ${moveSaid(line[0])}` : "";
}

function update() {
  const now = trail(), { at, moves, first } = now, c = positionAt(moves, at), last = moves[at - 1], done = !!over();
  const targets = game.from ? hand().moves({ square: game.from, verbose: true }).map((m) => m.to) : [];
  board.draw(c, { flip: flipped(), last: last ? [last.from, last.to] : [], from: game.from, targets, mine: done ? c.turn() : playing() && game.you });
  $("bar").classList.toggle("flip", flipped());
  drawPlayers();
  if (game.clock) drawClocks();
  drawMoves(played());
  drawReview();
  $("line").textContent = game.line ? `Your moves: ${lineOf(moves.slice(first), first)}` : status();
  const can = { start: at > first, back: at > first, next: at < moves.length, end: at < moves.length, flip: true, copy: done, leave: !!game.line,
    undo: !game.clock && !game.line && !game.off && (game.resigned || moves.some((m) => m.color === game.you)), resign: playing(), engine: done };
  for (const b of document.querySelectorAll("[data-do]")) {
    const name = b.dataset.do, gone = HIDDEN.includes(name) && !can[name];
    if (gone && b === document.activeElement) $("board").querySelector('[tabindex="0"]').focus({ preventScroll: true });
    b.hidden = gone;
    b.setAttribute("aria-disabled", String(!can[name]));
  }
  button("flip").setAttribute("aria-pressed", String(view.flip));
  button("engine").setAttribute("aria-pressed", String(view.engine));
}

const verdict = () => (judged() && trail().evals[trail().at] ? [$("value").textContent, bestSaid] : []);

function step(to, note) {
  const { first, moves } = trail();
  (game.line || game).at = Math.max(first, Math.min(moves.length, to));
  game.from = "";
  update();
  const { at, evals } = trail();
  say(joined(". ", [note, at ? said(moves, at, evals) : "Start of the game", ...verdict()]));
}

function show(to, note) {
  game.line = null;
  step(to, note);
}

function ticket() {
  const now = game, turn = (now.turn = {});
  return () => game === now && now.turn === turn;
}

function finish() {
  game.clock?.stop();
  review();
  const now = game;
  setTimeout(() => {
    if (game !== now || !over()) return;
    $("result").textContent = over();
    $("occasion").textContent = joined(" ", [`You played ${SIDES[now.you]} against Rafflesia at ${now.level.name}${now.clock ? ` with a ${now.clock.text} clock` : ""}.`, lasted(Math.ceil(played().length / 2))]);
    card.returnValue = "";
    card.show();
    riseIn(card);
    card.querySelector("button").focus({ preventScroll: true });
  }, PAUSE);
}

const lasted = (n) => n && `The game lasted ${n} move${n === 1 ? "" : "s"}.`;

function closed() {
  if (card.returnValue === "again") { start(); return; }
  if (card.returnValue === "look") ($("moves").querySelector("[aria-current]") || $("moves").querySelector("button"))?.focus({ preventScroll: true });
}

function endGame() {
  update();
  say(status());
  finish();
}

function play(move) {
  const m = game.c.move(move);
  game.clock?.moved(m.color);
  game.at = played().length;
  game.from = "";
  update();
  if (over()) finish();
  return moveSaid(m);
}

async function reply(wait = 0) {
  const now = game, current = ticket(), k = now.clock, side = now.c.turn(), from = performance.now();
  try {
    const move = await choose(engine.ask, now.c, now.level, k && now.level.ms && timeOf(k.left(side), k.more));
    if (!current()) return;
    const pause = Math.max(wait, k ? (now.level.ms ? 0 : Math.min(PAUSE, k.left(side) / 20)) : PAUSE);
    await new Promise((done) => setTimeout(done, pause - (performance.now() - from)));
    if (!current()) return;
    say(`Rafflesia plays ${play(move)}. ${status()}`);
  } catch {
    if (!current()) return;
    now.failed = true;
    update();
    say(status());
  }
}

const final = (c) => ({ cp: 0, ...(c.isCheckmate() && { mate: c.turn() === "w" ? -1 : 1 }) });

async function review() {
  const now = game, current = ticket(), all = played().length;
  now.evals = [];
  try {
    for (let i = 0; i <= all; i++) {
      const ev = await engine.ask({ ...positionOf(now.c, i), ms: REVIEW });
      if (!current()) return;
      now.evals.push(ev || final(now.c));
      update();
    }
  } catch {
    if (!current()) return;
    now.evals.failed = true;
    update();
  }
}

async function weigh() {
  const L = game.line, now = game, c = L.c, at = L.at, ev = await engine.ask({ ...positionOf(c), ms: DEEP });
  if (game !== now || game.line !== L || L.at !== at) return null;
  L.evals[at] = ev || final(c);
  update();
  return ev;
}

async function answer() {
  const L = game.line;
  try {
    const ev = await weigh();
    if (!ev?.line || !view.engine || L.c.isGameOver()) return;
    const m = L.c.move(ev.line[0]);
    L.at = L.c.history().length;
    update();
    say(joined(". ", [`Rafflesia plays ${moveSaid(m)}`, lineEnd()]));
    await weigh();
  } catch {}
}

function branch(move) {
  const { at, evals, moves } = trail();
  const L = (game.line ||= { first: at });
  L.c = replay(moves.slice(0, at));
  L.evals = evals.slice(0, at + 1);
  const m = L.c.move(move);
  L.at = at + 1;
  game.from = "";
  update();
  return joined(". ", [moveSaid(m), lineEnd()]);
}

function askPiece(color) {
  const box = $("promote");
  box.returnValue = "";
  box.querySelectorAll("button").forEach((b) => b.replaceChildren(pieceImage(b.value, color), NAMES[b.value]));
  box.showModal();
  return new Promise((done) => box.addEventListener("close", () => done(box.returnValue), { once: true }));
}

async function moveTo(to) {
  const now = game, from = now.from, c = hand(), all = c.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (!all.length) { game.from = ""; update(); say(`${from} to ${to} is not a legal move.`); return; }
  const promotion = all[0].promotion && (await askPiece(c.turn()));
  if (all[0].promotion && (!promotion || game !== now || game.from !== from)) return;
  if (over()) { say(branch({ from, to, promotion })); if (view.engine) answer(); return; }
  say(joined(". ", [play({ from, to, promotion }), over()]));
  if (!over()) reply();
}

function reach() {
  const to = hand().moves({ square: game.from, verbose: true }).map((m) => m.to);
  return to.length ? `Picked up. It can move to ${to.join(", ")}.` : "This piece cannot move.";
}

function press(at) {
  const done = !!over();
  if (!done && !yours()) { say(status()); return; }
  if (!done && game.at < played().length) { game.at = played().length; game.from = ""; update(); }
  const c = hand();
  if (c.get(at)?.color === c.turn()) {
    game.from = game.from === at ? "" : at;
    update();
    say(game.from ? reach() : "Put down.");
  } else if (game.from) moveTo(at);
  else say(done ? `${SIDES[c.turn()]} is to move here.` : "Pick up one of your pieces first.");
}

function start() {
  engine.stop();
  card.close();
  const wish = Object.fromEntries(new FormData($("setup")));
  const you = wish.colour === "r" ? (Math.random() < 0.5 ? "w" : "b") : wish.colour;
  game = { c: new Chess(), you, level: LEVELS[wish.level], at: 0, from: "", evals: [], clock: openClock(wish.clock) };
  update();
  board.goTo(`e${you === "w" ? 2 : 7}`);
  const { done } = board.form(ROWS);
  say(status());
  if (!yours()) reply(done);
}

function undo() {
  engine.stop();
  Object.assign(game, { turn: null, evals: [], failed: false, from: "" });
  if (game.resigned) game.resigned = false;
  else do game.c.undo(); while (game.c.turn() !== game.you);
  game.at = played().length;
  update();
  say(`Taken back. ${status()}`);
  if (playing() && !yours()) reply();
}

function resign() {
  engine.stop();
  Object.assign(game, { resigned: true, from: "", at: played().length });
  endGame();
}

function pgn() {
  const copy = replay(played()), names = { [game.you]: "You", [other(game.you)]: `Rafflesia (${game.level.name})` };
  const winner = game.resigned ? other(game.you) : game.flag && over().includes("draw") ? "" : game.flag ? other(game.flag) : game.c.isCheckmate() ? other(game.c.turn()) : "";
  const tags = { Event: "Game against Rafflesia", Site: location.href.split("#")[0], White: names.w, Black: names.b, ...(game.clock && { TimeControl: game.clock.text.replace(/^(\d+)/, (n) => n * 60) }), Result: winner ? (winner === "w" ? "1-0" : "0-1") : "1/2-1/2" };
  Object.entries(tags).forEach(([key, value]) => copy.setHeader(key, value));
  return copy.pgn({ maxWidth: 80 });
}

async function copyMoves() {
  try { await navigator.clipboard.writeText(pgn()); say("The moves are copied."); } catch { say("The moves could not be copied."); }
}

function tick() {
  const k = game.clock, side = k?.running();
  if (!side) return;
  drawClocks();
  if (k.left(side) <= 0) {
    engine.stop();
    Object.assign(game, { flag: side, turn: null, from: "", at: played().length, line: null });
    endGame();
    return;
  }
  const warn = WARN.find((at) => k.left(game.you) <= at && !k.told.has(at));
  if (warn) { WARN.filter((at) => at >= warn).forEach((at) => k.told.add(at)); say(`${warn >= 60000 ? "1 minute" : `${warn / 1000} seconds`} left on your clock.`); }
}

const acts = {
  start: () => step(0), back: () => step(trail().at - 1), next: () => step(trail().at + 1), end: () => step(Infinity),
  undo, resign, copy: copyMoves,
  flip: () => { view.flip = !view.flip; update(); say(view.flip ? "The board is turned." : "The board is turned back."); },
  engine: () => { view.engine = !view.engine; update(); say(joined(". ", [view.engine ? "Engine on" : "Engine off", ...verdict()])); },
  leave: () => show(game.at, "Back to the game"),
};
const KEYS = { ArrowLeft: "back", ArrowRight: "next", Home: "start", End: "end", Escape: "leave" };

function choices(id, name, options, checked) {
  options.forEach(([value, text]) => {
    const label = make("label");
    label.append(make("input", { type: "radio", name, value, checked: value === checked }), text);
    $(id).append(label);
  });
}

function drawScale() {
  const [low, high] = [400, 3000];
  $("scale").replaceChildren(...LEVELS.map(({ name, elo }) => {
    const item = make("li");
    item.append(make("span", { className: "level", textContent: name }), make("span", { className: "elo", textContent: `about ${elo}` }));
    item.style.setProperty("--at", (elo - low) / (high - low));
    return item;
  }));
}

function facts(text, bytes, packed) {
  const kb = (n) => `${(n / 1000).toFixed(1)} KB`, version = text.match(/version: "([^"]+)"/)?.[1];
  const values = { size: kb(bytes), packed: kb(packed), version };
  for (const e of document.querySelectorAll("[data-fact]")) if (values[e.dataset.fact]) e.textContent = values[e.dataset.fact];
}

async function measure() {
  try {
    const raw = await (await fetch(FILE)).arrayBuffer();
    const packed = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    facts(new TextDecoder().decode(raw), raw.byteLength, packed.byteLength);
  } catch {}
}

const board = openBoard($("board"), $("ranks"), $("files"), press);
choices("colour", "colour", [["w", "White"], ["b", "Black"], ["r", "Random"]], "w");
choices("level", "level", LEVELS.map((l, i) => [String(i), l.name]), "1");
choices("clock", "clock", CONTROLS.map((c) => [c, c || "None"]), "");
["q", "r", "b", "n"].forEach((type) => {
  $("choices").append(make("button", { value: type }));
});
$("setup").addEventListener("submit", (e) => { e.preventDefault(); start(); });
card.addEventListener("close", closed);
$("graph").addEventListener("click", (e) => {
  const r = $("graph").getBoundingClientRect();
  show(Math.round(((e.clientX - r.left) / r.width) * played().length));
});
document.addEventListener("click", (e) => { if (card.open && !card.contains(e.target)) card.close(); });
const act = (b) => { if (b.getAttribute("aria-disabled") !== "true") acts[b.dataset.do](); };
document.querySelectorAll("[data-do]").forEach((b) => b.addEventListener("click", () => act(b)));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && card.open) { e.preventDefault(); card.close(); return; }
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, dialog")) return;
  if (e.key === "t") { say(game.clock ? `Your clock: ${clockText(game.clock.left(game.you))}. Rafflesia: ${clockText(game.clock.left(other(game.you)))}.` : "This game has no clock."); return; }
  const name = KEYS[e.key];
  if (!name || !(e.key === "Escape" || e.target === document.body || e.target.closest("#moves, .tools"))) return;
  e.preventDefault();
  act(button(name));
});
document.addEventListener("visibilitychange", () => { if (document.hidden) game.clock?.pause(); else game.clock?.resume(); });
setInterval(tick, 100);
update();
const opening = board.form(ROWS, 250).moves;
opening.forEach((m) => m.pause());
const seen = new IntersectionObserver(([x]) => {
  if (!x.isIntersecting) return;
  seen.disconnect();
  opening.filter((m) => m.playState === "paused").forEach((m) => m.play());
}, { threshold: 0.2 });
seen.observe($("board"));
wake();
drawScale();
measure();
