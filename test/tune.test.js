import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weights } from "../index.js";
import { others, scaleOf, shareOf, written } from "../tools/tune.js";

test("the shares of the weights add up to the evaluation", () => {
  const rest = others().map(([end, i]) => end[i]);
  for (const fen of ["r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 b - - 0 9", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", "4k3/8/8/8/8/8/8/4K3 w - - 0 1"]) {
    const { squares, middle, rest: shares, score } = shareOf(fen);
    const worth = (p, end) => { const at = Math.abs(p) - 1, type = (at >> 6) + 1; return Math.sign(p) * (weights.worth[end][type] + weights.place[end][type][at & 63]); };
    const sum = squares.reduce((n, p) => n + worth(p, 0) * middle + worth(p, 1) * (1 - middle), 0) + shares.reduce((n, v, i) => n + v * rest[i], 0);
    assert.ok(Math.abs(sum - score) < 1.5, `${fen}: ${sum} and ${score}`);
  }
});

test("the weights are written as they stand in the engine", () => {
  assert.ok(readFileSync(new URL("../rafflesia.js", import.meta.url), "utf8").includes(written()));
});

test("the scale of scores is found", () => {
  const scores = Array.from({ length: 200 }, (_, i) => i * 10 - 1000);
  assert.ok(Math.abs(scaleOf(scores, scores.map((s) => 1 / (1 + Math.exp(-s * .005)))) - .005) < 1e-5);
});
