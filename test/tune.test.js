import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { weights } from "../index.js";
import { chance, isQuiet, scaleOf } from "../tools/kit.js";
import { others, renewed, shareOf } from "../tools/tune.js";
import { boxOf, read, run, withFile } from "./help.js";

test("the shares of the weights add up to the evaluation", () => {
  const rest = others().map(([end, i]) => end[i]);
  for (const fen of ["r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 b - - 0 9", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    "4k3/pp6/8/3Q4/8/8/PP6/R3K2R w - - 0 1", "8/P5k1/8/8/8/8/5PPP/6K1 w - - 0 1"]) {
    const { squares, middle, rest: shares, score } = shareOf(fen);
    const worth = (p, end) => { const at = Math.abs(p) - 1, type = (at >> 6) + 1; return Math.sign(p) * (weights.worth[end][type] + weights.place[end][type][at & 63]); };
    const sum = squares.reduce((n, p) => n + worth(p, 0) * middle + worth(p, 1) * (1 - middle), 0) + shares.reduce((n, v, i) => n + v * rest[i], 0);
    assert.ok(Math.abs(sum - score) < 1.5, `${fen}: ${sum} and ${score}`);
  }
});

test("the weights are written so that the engine reads them back", () => {
  const source = read("rafflesia.js"), knights = weights.place[0][2], was = [...knights];
  assert.equal(renewed(source), source);
  knights.forEach((_, i) => { knights[i] = (i - 32) * 15; });
  assert.deepEqual([...boxOf(renewed(source)).rafflesia.weights.place[0][2]], knights);
  was.forEach((v, i) => { knights[i] = v; });
});

test("the scale of scores is found", () => {
  const scores = Array.from({ length: 200 }, (_, i) => i * 10 - 1000);
  assert.ok(Math.abs(scaleOf(scores, scores.map((s) => chance(s, .005))) - .005) < 1e-5);
});

test("a move is quiet unless it captures, en passant too, or promotes, or the side to move is in check", () => {
  const quiet = (fen, move) => isQuiet(new Chess(fen), move);
  assert.ok(quiet("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5e6"));
  assert.ok(!quiet("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6"));
  assert.ok(!quiet("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5"));
  assert.ok(!quiet("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8q"));
  assert.ok(!quiet("4k3/8/8/8/8/8/8/R3K2r w - - 0 1", "e1d2"));
  assert.ok(quiet("4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1", "e1h1"));
});

test("games are played in workers, and their positions written with the results", () => {
  withFile("positions.txt", (file) => {
    const { status, stdout } = run("tools/tune.js", "play", file, "--games", "8", "--depth", "2", "--jobs", "2"), lines = readFileSync(file, "utf8").trim().split("\n");
    assert.deepEqual([status, stdout], [0, `${lines.length} positions\n`]);
    for (const line of lines) assert.match(line, /^[^;]+ [wb] [^;]+;-?\d+;(0|0\.5|1)$/);
  });
});
