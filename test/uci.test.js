import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { version } from "../index.js";
import { infoOf, positionOf, timeFor } from "../uci.js";
import { eloOf, resultOf } from "../tools/match.js";

/** Sends lines to the engine, each once the answer to the one before has come, and gives all that it said. */
async function talk(steps) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("../uci.js", import.meta.url))]);
  let said = "";
  child.stdout.on("data", (text) => { said += text; });
  for (const [line, answer] of steps) {
    const from = said.length;
    child.stdin.write(line + "\n");
    while (answer && !said.slice(from).includes(answer)) await new Promise((next) => child.stdout.once("data", next));
  }
  child.stdin.end();
  await new Promise((next) => child.once("close", next));
  return said;
}

test("the engine introduces itself and plays", { timeout: 10000 }, async () => {
  const said = await talk([["uci", "uciok"], ["isready", "readyok"], ["position startpos moves f2f3 e7e5 g2g4"], ["go movetime 200", "bestmove"]]);
  assert.ok(said.startsWith(`id name Rafflesia ${version}\n`));
  assert.match(said, /score mate 1 .*pv d8h4\nbestmove d8h4\n$/);
});

test("stop ends an endless search, and the next one works", { timeout: 10000 }, async () => {
  const said = await talk([["go infinite", "info depth 5"], ["stop", "bestmove"], ["go depth 2", "bestmove"]]);
  assert.equal(said.match(/bestmove [a-h]\d/g).length, 2);
});

test("nothing of a search that was stopped comes after its best move", { timeout: 20000 }, async () => {
  const once = [["position fen 8/8/8/4k3/8/8/8/K6R w - - 0 1"], ["go infinite", "info depth 5"], ["stop\nposition startpos\ngo infinite", "info depth 5"], ["stop", "bestmove"]];
  const answers = (await talk(Array(30).fill(once).flat())).split("bestmove");
  assert.equal(answers.length, 61);
  for (let i = 1; i < 60; i += 2) assert.doesNotMatch(answers[i], / pv (a1|h1)/);
});

test("an endless search waits for stop, even after a mate", { timeout: 10000 }, async () => {
  const said = await talk([["position fen 6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1"], ["go infinite", "mate 1"], ["isready", "readyok"], ["stop", "bestmove"]]);
  assert.ok(said.indexOf("readyok") < said.indexOf("bestmove a1a8"));
});

test("a broken position, a wrong move and an unknown order do not stop the engine", { timeout: 10000 }, async () => {
  const said = await talk([["xyzzy"], ["position fen junk"], ["go depth 2", "bestmove 0000"], ["position startpos moves e2e5"], ["go depth 2", "bestmove 0000"],
    ["position startpos"], ["go depth 2", "bestmove"]]);
  assert.match(said, /Not a chess position: junk/);
  assert.match(said, /Not a legal move: e2e5/);
  assert.match(said, /bestmove [a-h]\d[a-h]\d\n$/);
});

test("the last search is finished when the input ends", { timeout: 10000 }, async () => {
  assert.match(await talk([["go movetime 200"]]), /bestmove [a-h]\d/);
});

test("the time for a move comes from the clock", () => {
  const go = (text, white = true) => timeFor(text.split(" "), white);
  assert.equal(go("movetime 500"), 490);
  assert.equal(go("infinite"), Infinity);
  assert.equal(go("depth 8"), Infinity);
  assert.equal(go(""), 1000);
  assert.equal(go("wtime 60000 btime 30000"), 1970);
  assert.equal(go("wtime 60000 btime 30000", false), 970);
  assert.equal(go("wtime 60000 winc 1000"), 2770);
  assert.ok(go("wtime 900 winc 5000") <= 300);
  assert.equal(go("wtime 10"), 1);
  assert.equal(go("wtime -50"), 1);
});

test("positions and results are read and written as UCI has them", () => {
  assert.deepEqual(positionOf("fen 4k3/8/8/8/8/8/8/4K3 b - - moves e8e7".split(" ")), { fen: "4k3/8/8/8/8/8/8/4K3 b - -", moves: ["e8e7"] });
  assert.equal(infoOf({ depth: 3, cp: 40, nodes: 100, line: ["e7e5"] }, false, 10), "info depth 3 score cp -40 nodes 100 time 10 nps 10000 pv e7e5");
  assert.match(infoOf({ depth: 3, mate: -2, nodes: 100, line: ["e7e5"] }, false, 0), /score mate 2 /);
});

test("a match is turned into a difference in rating", () => {
  assert.equal(eloOf(.5), 0);
  assert.equal(Math.round(eloOf(.75)), 191);
  const { score, elo, from, to } = resultOf({ win: 10, draw: 20, loss: 10 });
  assert.deepEqual([score, elo, from < 0, to > 0], [.5, 0, true, true]);
  assert.equal(resultOf({ win: 4, draw: 0, loss: 0 }).elo, Infinity);
});
