import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { Chess } from "chess.js";
import { version, think, evaluate, perft, moves, clear } from "../index.js";
import { START } from "../tools/kit.js";
import { read } from "./help.js";

/** https://www.chessprogramming.org/Perft_Results */
const COUNTS = [
  [START, 4, 197281],
  ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
  ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 5, 674624],
  ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", 4, 422333],
  ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62379],
  ["r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", 3, 89890],
];

test("the move generator finds the known number of positions", () => {
  for (const [fen, depth, count] of COUNTS) assert.equal(perft(fen, depth), count, fen);
});

test("the legal moves are those chess.js finds", () => {
  for (const [fen] of [...COUNTS, ["R5k1/5ppp/8/8/8/8/8/4K3 b - - 1 1"], ["7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"]]) {
    const known = new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ""));
    assert.deepEqual(moves(fen).sort(), known.sort(), fen);
  }
});

test("mates are found and counted from White's side", () => {
  for (const [fen, mate, move] of [
    ["6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1", 1, "a1a8"],
    ["rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2", -1, "d8h4"],
    ["kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1", 2, "a1a6"],
  ]) {
    const found = think(fen, { ms: 3000 });
    assert.equal(found.mate, mate, fen);
    assert.equal(found.line[0], move, fen);
    assert.ok(!("cp" in found));
  }
});

test("a piece that can be won is won", () => {
  const { cp, line } = think("4k3/8/8/3q4/8/2N5/8/4K2R w K - 0 1", { depth: 6 });
  assert.equal(line[0], "c3d5");
  assert.ok(cp > 500);
});

test("a position without a legal move has no best move", () => {
  for (const fen of ["R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1", "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"]) assert.equal(think(fen, { ms: 50 }), null);
});

test("a position that would come again counts as a draw, as the moves played are known", () => {
  const fen = "7k/8/8/8/8/8/q6P/7K w - - 0 1";
  assert.ok(think(fen, { depth: 5 }).cp < -400);
  const again = think(fen, { depth: 5, moves: ["h1g1", "h8g8", "g1h1", "g8h8"] });
  assert.equal(again.cp, 0);
  assert.equal(again.line[0], "h1g1");
});

test("a position comes again after a pawn went two squares, when no pawn could take it en passant", () => {
  const again = think("7k/8/8/8/8/8/q6P/7K w - - 0 1", { depth: 5, moves: ["h2h4", "h8g8", "h1g1", "g8h8"] });
  assert.equal(again.cp, 0);
  assert.equal(again.line[0], "g1h1");
});

test("fifty moves without a capture or a pawn move are a draw, unless the last one mates", () => {
  const rook = (half) => think(`7k/8/8/8/8/8/R7/K7 w - - ${half} 80`, { depth: 5 });
  for (const half of [0, "", "x", -5]) assert.ok(rook(half).cp > 300, String(half));
  for (const half of [99, 100, 1e9]) assert.equal(rook(half).cp, 0, String(half));
  assert.equal(think("6k1/5ppp/8/8/8/8/8/R3K3 w - - 99 80", { depth: 4 }).mate, 1);
  assert.ok(think("7k/8/8/8/8/8/R6P/K7 w - - 99 80", { depth: 4 }).cp > 300);
  assert.equal(think("7k/8/8/8/8/8/R7/K7 w - - 98 80", { depth: 4, moves: ["a2b2"] }).cp, 0);
});

test("a king with a lone knight or bishop only draws, one with a pawn may win", () => {
  for (const piece of "NB") assert.equal(think(`4k3/8/8/8/8/8/8/3${piece}K3 w - - 0 1`, { depth: 5 }).cp, 0);
  assert.ok(think("4k3/8/8/8/8/8/4P3/3NK3 w - - 0 1", { depth: 5 }).cp > 200);
});

test("both halves of the keys of a position carry information", () => {
  const box = {}, rows = [];
  runInNewContext(read("rafflesia.js").replace("globalThis.rafflesia = {", "globalThis.keys = ZP; $&"), box);
  box.keys[0].forEach((low, i) => {
    let key = BigInt.asUintN(32, BigInt(low)) << 32n | BigInt.asUintN(32, BigInt(box.keys[1][i]));
    for (const row of rows) if ((key ^ row) < key) key ^= row;
    if (key) { rows.push(key); rows.sort((a, b) => (a < b ? 1 : -1)); }
  });
  assert.equal(rows.length, 64);
});

test("a move that is not legal is refused, and more moves than can be kept", () => {
  assert.throws(() => think(START, { moves: ["e2e5"] }), /Not a legal move: e2e5/);
  const there = ["g1f3", "g8f6", "f3g1", "f6g8"];
  assert.ok(think(START, { depth: 2, moves: Array(1000).fill(there).flat() }));
  assert.throws(() => think(START, { moves: Array(5000).fill(there).flat() }), /Too many moves: 20000/);
});

test("every line is legal, at every depth told", () => {
  for (const [fen] of COUNTS) {
    const depths = [];
    const last = think(fen, { depth: 6, tell: ({ line, depth }) => { depths.push(depth); const b = new Chess(fen); for (const m of line) b.move(m); } });
    assert.deepEqual(depths, [1, 2, 3, 4, 5, 6]);
    assert.equal(last.depth, 6);
    assert.ok(last.nodes > 0);
  }
});

test("a board full of queens is judged and searched", () => {
  const full = "7k/6pp/8/QQQQQQQQ/QQQQQQQQ/QQQQQQQQ/QQQQQQQQ/QQQQQQQK b - - 0 1";
  assert.ok(evaluate(full) < -20000 && evaluate(full) > -29800);
  assert.ok(think(full, { depth: 3 }).line.length);
});

test("a move that is clear takes less than the time allowed", () => {
  const times = [300, 700, 1500], allowed = 2 * times.reduce((a, b) => a + b), from = Date.now();
  for (const [fen, move] of [["7k/5ppp/8/8/8/8/1r6/K7 w - - 0 1", "a1b2"], ["rnbqkbnr/pppp1ppp/8/4p3/4P2Q/8/PPPP1PPP/RNB1KBNR b KQkq - 0 1", "d8h4"]]) {
    for (const ms of times) { clear(); assert.equal(think(fen, { ms }).line[0], move); }
  }
  assert.ok(Date.now() - from < .75 * allowed);
});

test("the time is kept, and one move is found however short it is", () => {
  const taken = (fen, settings) => { const from = Date.now(); think(fen, settings); return Date.now() - from; };
  for (const fen of [START, "k7/8/1qqqqqqq/1qqqqqqq/1QQQQQQQ/1QQQQQQQ/8/K7 w - - 0 1"]) assert.ok(taken(fen, { ms: 300 }) < 500);
  assert.ok(taken(START, { ms: 5000, aim: 20 }) < 1500);
  for (const aim of [5000, "x"]) assert.ok(taken(START, { ms: 100, aim }) < 300);
  for (const ms of [0, -1, null, "", "x", "50"]) assert.ok(think(START, { ms }).line[0], String(ms));
  for (const depth of [0, -1, "x", "2"]) assert.ok(think(START, { ms: 50, depth }).line[0], String(depth));
});

test("the evaluation is the same for a mirrored position", () => {
  const mirrored = (fen) => {
    const [pos, side, castle, ep] = fen.split(" "), swap = (s) => s.replace(/[a-z]/gi, (c) => (c < "a" ? c.toLowerCase() : c.toUpperCase()));
    return [swap(pos.split("/").reverse().join("/")), side === "w" ? "b" : "w", swap(castle), ep].join(" ");
  };
  for (const [fen] of COUNTS) assert.equal(evaluate(fen), evaluate(mirrored(fen)), fen);
});

test("text that is no position is refused", () => {
  for (const fen of [undefined, null, "", "junk", START.replace("KBNR", "KBN"), START.replace("K", "Q"), START.replace(" w ", " x "),
    START.replace("PPPPPPPP", "PPPP9"), START.replace("KQkq", "AHah"), "P3k3/8/8/8/8/8/8/4K3 w - - 0 1"]) {
    assert.throws(() => think(fen), /Not a chess position/, String(fen));
  }
  assert.throws(() => think("4k3/8/8/8/8/8/8/4RK2 w - - 0 1"), /in check/);
});

test("a short position is enough, and a wrong en passant square is ignored", () => {
  assert.ok(think("4k3/8/8/8/8/8/4P3/4K3 w", { depth: 3 }));
  assert.equal(perft("4k3/8/8/8/8/8/4P3/4K3 w - e6", 2), perft("4k3/8/8/8/8/8/4P3/4K3 w - -", 2));
});

test("the version is the same everywhere", () => {
  assert.equal(JSON.parse(read("package.json")).version, version);
  assert.match(read("NEWS.md"), new RegExp(`^# ${version}`, "m"));
});
