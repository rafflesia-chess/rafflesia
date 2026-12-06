import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";
import { version } from "../index.js";
import { infoOf, positionOf, timeFor } from "../uci.js";
import { timeOf } from "../clock.js";
import { clockOf, eloOf, game, resultOf, verdictOf } from "../tools/match.js";
import { pathOf, read, run, withFile } from "./help.js";

/** Sends lines to the engine, each once the answer to the one before has come, and gives all that it said. */
async function talk(steps) {
  const child = spawn(process.execPath, [pathOf("uci.js")]);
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

test("several threads find the same mate, stop, and play again with one", { timeout: 10000 }, async () => {
  const said = await talk([["uci", "Threads type spin"], ["setoption name Threads value 4"], ["ucinewgame"], ["position startpos moves f2f3 e7e5 g2g4"], ["go movetime 200", "bestmove"],
    ["position startpos"], ["go infinite", "info depth 5"], ["stop", "bestmove"], ["setoption name Threads value 1"], ["go depth 3", "bestmove"]]);
  assert.match(said, /bestmove d8h4\n/);
  assert.equal(said.match(/bestmove [a-h]\d/g).length, 3);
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
  assert.deepEqual(go("movetime 500"), { ms: 490 });
  assert.deepEqual(go("infinite"), { ms: Infinity });
  assert.deepEqual(go("depth 8"), { ms: Infinity });
  assert.deepEqual(go(""), { ms: 1000 });
  assert.deepEqual(go("wtime 66000 btime 33000"), { ms: 8970, aim: 2970 });
  assert.deepEqual(go("wtime 66000 btime 33000", false), { ms: 4470, aim: 1470 });
  assert.deepEqual(go("wtime 66000 winc 1000"), { ms: 11970, aim: 3970 });
  assert.deepEqual(go("wtime 60000 movestogo 2"), { ms: 19970, aim: 19970 });
  assert.deepEqual(go("wtime 900 winc 5000"), { ms: 270, aim: 270 });
  for (const text of ["wtime 10", "wtime 0", "wtime -50"]) assert.deepEqual(go(text), { ms: 1, aim: 1 });
});

test("positions and results are read and written as UCI has them", () => {
  assert.deepEqual(positionOf("fen 4k3/8/8/8/8/8/8/4K3 b - - moves e8e7".split(" ")), { fen: "4k3/8/8/8/8/8/8/4K3 b - -", moves: ["e8e7"] });
  assert.equal(infoOf({ depth: 3, cp: 40, nodes: 100, line: ["e7e5"] }, false, 10), "info depth 3 score cp -40 nodes 100 time 10 nps 10000 pv e7e5");
  assert.match(infoOf({ depth: 3, mate: -2, nodes: 100, line: ["e7e5"] }, false, 0), /score mate 2 /);
});

test("a match is turned into a difference in rating", () => {
  assert.equal(eloOf(.5), 0);
  assert.equal(Math.round(eloOf(.75)), 191);
  const { score, elo, from, to } = resultOf([2, 4, 8, 4, 2]);
  assert.deepEqual([score, elo, from < 0, to > 0], [.5, 0, true, true]);
  assert.equal(resultOf([0, 0, 0, 0, 2]).elo, Infinity);
  assert.deepEqual(resultOf([0, 0, 9, 0, 0]), { score: .5, elo: 0, from: 0, to: 0 });
});

test("a match ends once it is clear whether an engine is stronger", () => {
  assert.equal(verdictOf([0, 0, 0, 0, 49], 10), null);
  assert.equal(verdictOf([0, 0, 0, 0, 50], 10), true);
  assert.equal(verdictOf([0, 0, 50, 0, 0], 10), false);
  assert.equal(verdictOf([10, 20, 40, 20, 10], 10), null);
  assert.equal(verdictOf([100, 200, 400, 300, 200], 10), true);
  assert.equal(verdictOf([200, 300, 400, 200, 100], 10), false);
});

test("the openings are all different and can be played", () => {
  const lines = read("tools/openings.txt").trim().split("\n");
  const ends = lines.map((line) => { const board = new Chess(); for (const san of line.split(" ")) board.move(san); return board.fen(); });
  assert.deepEqual([lines.length, new Set(ends).size], [500, 500]);
});

test("a clock is read, counts down and decides the game", async () => {
  assert.deepEqual(clockOf("120+1"), { start: 120000, more: 1000 });
  assert.deepEqual(clockOf(".5"), { start: 500, more: 0 });
  assert.deepEqual(clockOf("1+0.0704"), { start: 1000, more: 70 });
  for (const text of ["", "0+1", "0.0001", "2m", "1+", "-5+1"]) assert.throws(() => clockOf(text), /Not a clock/);
  const asked = [], player = (wait, replies) => ({
    fresh: async () => {},
    move: async (moves, time) => { asked.push(time); await new Promise((done) => setTimeout(done, wait)); return replies.shift(); },
  });
  const mate = () => [player(0, ["f2f3", "g2g4"]), player(0, ["e7e5", "d8h4"])];
  assert.equal(await game(...mate(), [], { start: 5000, more: 100 }), 0);
  assert.equal(asked[0], "wtime 5000 btime 5000 winc 100 binc 100");
  assert.match(asked[2], /^wtime 5\d\d\d btime 5\d\d\d /);
  assert.equal(await game(...mate(), [], { ms: 40 }), 0);
  assert.equal(asked[4], "movetime 40");
  const slow = player(60, ["e7e5"]), late = [];
  assert.equal(await game(player(0, ["f2f3"]), slow, [], { start: 20, more: 0 }, (engine) => late.push(engine)), 1);
  assert.deepEqual(late, [slow]);
  await assert.rejects(game(player(0, ["e2e5"]), player(0, []), [], { ms: 40 }), /e2e5 is not legal/);
});

test("a match ends when an engine fails in every game", () => {
  withFile("broken.mjs", (file) => {
    writeFileSync(file, `import { createInterface } from "node:readline";
      const says = { uci: "uciok", isready: "readyok" };
      createInterface({ input: process.stdin }).on("line", (l) => { if (says[l]) console.log(says[l]); if (l.startsWith("go") || l === "quit") process.exit(1); });`);
    const { status, stdout } = run("tools/match.js", `node ${file}`, `node ${file}`, "--clock", "1");
    assert.deepEqual([status, stdout], [0, "24 pairs of games broken off and not counted\n"]);
  });
});

test("a time or a number that cannot be read stops the match", () => {
  for (const words of [["--clock="], ["--clock", "2m"], ["--ms", "0"], ["--ms", "soon"], ["--games", "0"], ["--games", "all"], ["--gain="], ["--gain=-5"], ["--jobs", "0"]]) {
    assert.match(run("tools/match.js", "node", "node", ...words).stderr, /Not a (clock|time|number)/);
  }
});

test("an engine without a move gives up", async () => {
  const engine = (move) => ({ fresh() {}, move: () => move });
  assert.equal(await game(engine(null), engine(null), ["e4"], { ms: 1 }), 1);
  assert.equal(await game(engine(null), engine(null), ["e4", "e5"], { ms: 1 }), 0);
});

test("the time of a move with a clock is the same in clock.js and over UCI", () => {
  assert.deepEqual(timeOf(66000, 1000), timeFor("wtime 66000 winc 1000".split(" "), true));
  assert.deepEqual(timeOf(60000, 0, 2), timeFor("wtime 60000 movestogo 2".split(" "), true));
  for (const left of [0, 10, -50]) assert.deepEqual(timeOf(left), { ms: 1, aim: 1 });
});
