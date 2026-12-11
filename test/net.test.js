import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { zstdCompressSync } from "node:zlib";
import { Chess } from "chess.js";
import { evaluate } from "../index.js";
import { START } from "../tools/kit.js";
import { partsOf, withNet, written } from "../tools/net.js";
import { COUNTS, boxOf, mirrored, read, run, withFile } from "./help.js";

const engineOf = (source) => boxOf(source).rafflesia;

/** The score of a net for a position, worked out slowly from its numbers. */
function scoreOf({ hidden, top, first, last }, fen) {
  const weights = Int8Array.from(Buffer.from(first, "base64")), board = new Chess(fen), side = +(board.turn() === "b");
  const sums = [0, 1].map((view) => {
    const sum = Array.from(weights.subarray(768 * hidden, 769 * hidden));
    board.board().flat().forEach((piece, i) => {
      if (!piece) return;
      const input = (+(piece.color === "b") ^ view) * 384 + ("pnbrqk".indexOf(piece.type) * 64) + (view ? i ^ 56 : i);
      for (let k = 0; k < hidden; k++) sum[k] += weights[input * hidden + k];
    });
    return sum;
  });
  return [sums[side], sums[side ^ 1]].flat().reduce((y, s, k) => y + Math.min(top, Math.max(0, s)) ** 2 * last[k], last[2 * hidden]) | 0;
}

test("the net gives the score its numbers stand for, the same for a mirrored position, and its sums follow the moves", () => {
  const text = written(Float32Array.from({ length: partsOf(8).size }, () => Math.random() - .5), 8, .005), source = withNet(text), net = engineOf(source);
  const numbers = JSON.parse(text);
  const found = (fen, moves) => { const { cp, nodes, line } = engineOf(source).think(fen, { moves, depth: 4 }); return { cp, nodes, line: [...line] }; };
  for (const [fen] of COUNTS) {
    assert.equal(net.evaluate(fen), scoreOf(numbers, fen), fen);
    assert.equal(net.evaluate(fen), net.evaluate(mirrored(fen)), fen);
  }
  for (let g = 0; g < 8; g++) {
    const board = new Chess(), moves = [];
    for (let i = 0; !board.isGameOver() && (i < 30 || board.fen().split(" ")[4] !== "0"); i++) {
      const list = board.moves({ verbose: true });
      moves.push(board.move(list[(i * 7919 + g * 104729) % list.length]).lan);
    }
    assert.deepEqual(found(START, moves), found(board.fen()), board.fen());
  }
});

const EVALS = [
  ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", [[20, { cp: 30, line: "d2d4 d7d5" }], [30, { cp: 18, line: "e2e4 e7e5" }]]],
  ["rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -", [[25, { cp: 40, line: "e4d5 d8d5" }]]],
  ["6k1/5ppp/8/8/8/8/8/R3K3 w Q -", [[40, { mate: 1, line: "a1a8" }]]],
  ["4k3/8/8/8/8/8/8/r3K3 w - -", [[30, { cp: -900, line: "e1e2 a1a2" }]]],
  ["8/P6k/8/8/8/8/8/K7 w - -", [[30, { cp: 800, line: "a7a8q h7g6" }]]],
  ["r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq -", [[30, { cp: 10, line: "e1h1 e8h8" }]]],
  ["rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -", [[30, { cp: 25, line: "e7e5 g1f3" }]]],
];
const lichess = (times) => Array(times).fill(EVALS.map(([fen, evals]) => JSON.stringify({ fen, evals: evals.map(([depth, pv]) => ({ knodes: 1000, depth, pvs: [pv] })) })).join("\n") + "\nnot a position\n").join("");

test("the quiet positions of the Lichess file are kept, with the score of the deepest evaluation", () => {
  withFile("positions.bin", (file) => {
    writeFileSync(`${file}.zst`, zstdCompressSync(lichess(1)));
    const { status, stdout } = run("tools/net.js", "prepare", `${file}.zst`, file, "--jobs", "1"), bytes = readFileSync(file), words = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    assert.deepEqual([status, stdout, bytes.length], [0, "3 positions\n", 96]);
    assert.deepEqual([...bytes.subarray(0, 9)], [255, 255, 0, 0, 0, 0, 255, 255, 12 | 10 << 4]);
    assert.deepEqual([0, 1, 2].map((n) => [words[n * 16 + 12], bytes[n * 32 + 28]]), [[18, 0], [10, 0], [25, 1]]);
    assert.equal(words[13], evaluate(`${EVALS[0][0]} 0 1`));
    assert.equal(words[2 * 16 + 13], -evaluate(`${EVALS[6][0]} 0 1`));
  });
});

test("a net is trained and written into a copy of the engine", () => {
  withFile("positions.bin", (file) => {
    writeFileSync(`${file}.zst`, zstdCompressSync(lichess(40)));
    const net = join(dirname(file), "new.js");
    assert.equal(run("tools/net.js", "prepare", `${file}.zst`, file, "--jobs", "2").status, 0);
    const { status, stdout } = run("tools/net.js", "train", file, "--hidden", "4", "--passes", "2", "--jobs", "2", "--out", net);
    assert.equal(status, 0);
    const errors = [...stdout.matchAll(/pass \d: error ([\d.]+)/g)].map(([, e]) => +e);
    assert.match(stdout, /^120 positions, 1 held back, 3085 numbers/);
    assert.ok(errors.length === 2 && errors[1] < errors[0], stdout);
    const source = readFileSync(net, "utf8"), without = (text) => text.replace(/\n  const NET = .*;\n/, "");
    assert.equal(without(source), without(read("rafflesia.js")));
    assert.notEqual(source, read("rafflesia.js"));
    assert.ok(engineOf(source).think(START, { depth: 3 }).line[0]);
  });
});
