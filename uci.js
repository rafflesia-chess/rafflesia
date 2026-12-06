#!/usr/bin/env node
/** Rafflesia for chess programs, over the UCI protocol: node uci.js [another version of rafflesia.js] */
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { timeOf } from "./clock.js";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** The time to think for the words after "go", as think() takes it: ms at most, and aim in a usual position, from timeOf() in clock.js with a clock. */
export function timeFor(words, white) {
  const after = (name) => { const i = words.indexOf(name); return i < 0 ? null : Number(words[i + 1]) || 0; };
  if (words.includes("infinite") || (after("depth") && after("movetime") == null && after("wtime") == null)) return { ms: Infinity };
  if (after("movetime") != null) return { ms: Math.max(1, after("movetime") - 10) };
  const left = after(white ? "wtime" : "btime"), more = after(white ? "winc" : "binc") || 0;
  return left == null ? { ms: 1000 } : timeOf(left, more, after("movestogo"));
}

/** The position and the moves after it, for the words after "position". */
export function positionOf(words) {
  const at = words.indexOf("moves"), head = at < 0 ? words : words.slice(0, at);
  return { fen: head[0] === "fen" ? head.slice(1).join(" ") : START, moves: at < 0 ? [] : words.slice(at + 1) };
}

/** What UCI wants to know of a result, seen from the side to move. */
export function infoOf(found, white, ms) {
  const sign = white ? 1 : -1, [kind, value] = found.mate == null ? ["cp", found.cp] : ["mate", found.mate];
  return `info depth ${found.depth} score ${kind} ${sign * value || 0} nodes ${found.nodes} time ${ms} nps ${Math.round(found.nodes / Math.max(1, ms) * 1000)} pv ${found.line.join(" ")}`;
}

function listen(engine) {
  const say = (text) => process.stdout.write(text + "\n");
  const buffer = new SharedArrayBuffer(globalThis.rafflesia.tableBytes), turn = new Int32Array(new SharedArrayBuffer(4));
  let worker = null, helpers = [], job = null, position = positionOf(["startpos"]), closing = false;

  function end(move) {
    say(`bestmove ${move || "0000"}`);
    job = null;
    Atomics.add(turn, 0, 1);
    if (closing) process.exit(0);
  }
  const spawn = (helper) => new Worker(new URL(import.meta.url), { workerData: { engine, buffer, ...(helper && { turn }) } })
    .on("error", (e) => { console.error(e.message); process.exit(1); });
  /** Runs n searches at once, which share the table of known positions: the first decides the move, the others only fill the table. */
  function threads(n) {
    while (helpers.length < n - 1) helpers.push(spawn(true));
    while (helpers.length > n - 1) helpers.pop().terminate();
  }
  function start() {
    const mine = worker = spawn(false);
    worker.on("message", ({ info, done, error }) => {
      if (!job || mine !== worker) return;
      if (error) { say(`info string ${error}`); end(); return; }
      if (info) { say(infoOf(info, job.white, Date.now() - job.at)); job.move = info.line[0]; if (job.stop) halt(); return; }
      job.move = done?.line[0]; job.over = true;
      if (!job.hold || job.stop) end(job.move);
    });
  }
  function halt() {
    if (!job) return;
    job.stop = true;
    if (job.over) { end(job.move); return; }
    if (!job.move) return;
    const { move } = job;
    job = null;
    worker.terminate(); start();
    end(move);
  }
  const orders = {
    uci: () => say(`id name Rafflesia ${globalThis.rafflesia.version}\nid author Massimiliano Canzi\noption name Threads type spin default 1 min 1 max 64\nuciok`),
    setoption: (words) => { if (!job && words[1]?.toLowerCase() === "threads") threads(Math.min(64, Math.max(1, Math.round(Number(words[3])) || 1))); },
    isready: () => say("readyok"),
    ucinewgame: () => { for (const w of [worker, ...helpers]) w.postMessage({ clear: true }); },
    position: (words) => { if (!job) position = positionOf(words); },
    go: (words) => {
      if (job) return;
      const white = (position.fen.split(" ")[1] !== "b") === (position.moves.length % 2 === 0), depth = words.indexOf("depth");
      job = { white, at: Date.now(), hold: words.includes("infinite") };
      const order = { ...position, ...timeFor(words, white), ...(depth < 0 ? {} : { depth: Number(words[depth + 1]) || 1 }) };
      worker.postMessage(order);
      for (const w of helpers) w.postMessage({ ...order, ms: Infinity, aim: Infinity, turn: Atomics.load(turn, 0) });
    },
    stop: halt,
    quit: () => process.exit(0),
  };
  start();
  const lines = createInterface({ input: process.stdin });
  lines.on("line", (line) => { const [order, ...words] = line.trim().split(/\s+/); if (Object.hasOwn(orders, order)) orders[order](words); });
  lines.on("close", () => { closing = true; if (!job) process.exit(0); if (job.hold) halt(); });
}

if (!isMainThread) {
  await import(workerData.engine);
  const { think, clear, table } = globalThis.rafflesia, { turn } = workerData;
  table(workerData.buffer);
  parentPort.on("message", (order) => {
    if (order.clear) { clear(); return; }
    const answer = turn ? () => {} : (message) => parentPort.postMessage(message);
    try { answer({ done: think(order.fen, { ...order, tell: (info) => answer({ info }), going: () => !turn || Atomics.load(turn, 0) === order.turn }) }); }
    catch (e) { answer({ error: e.message }); }
  });
} else if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) {
  const engine = process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL("rafflesia.js", import.meta.url).href;
  await import(engine);
  listen(engine);
}
