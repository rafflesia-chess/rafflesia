#!/usr/bin/env node
/** Rafflesia for chess programs, over the UCI protocol: node uci.js [another version of rafflesia.js] */
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** The time to think for the words after "go", as think() takes it: ms at most, and aim in a usual position. Never more than a third of the clock. */
export function timeFor(words, white) {
  const after = (name) => { const i = words.indexOf(name); return i < 0 ? null : Number(words[i + 1]) || 0; };
  if (words.includes("infinite") || (after("depth") && after("movetime") == null && after("wtime") == null)) return { ms: Infinity };
  if (after("movetime") != null) return { ms: Math.max(1, after("movetime") - 10) };
  const left = after(white ? "wtime" : "btime"), more = after(white ? "winc" : "binc") || 0;
  if (left == null) return { ms: 1000 };
  const share = left / (after("movestogo") || 22) + more, atMost = (time) => Math.max(1, Math.min(time, left / 3) - 30);
  return { ms: atMost(3 * share), aim: atMost(share) };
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
  let worker = null, job = null, position = positionOf(["startpos"]), closing = false;

  function end(move) {
    say(`bestmove ${move || "0000"}`);
    job = null;
    if (closing) process.exit(0);
  }
  function start() {
    const mine = worker = new Worker(new URL(import.meta.url), { workerData: { engine } });
    worker.on("message", ({ info, done, error }) => {
      if (!job || mine !== worker) return;
      if (error) { say(`info string ${error}`); end(); return; }
      if (info) { say(infoOf(info, job.white, Date.now() - job.at)); job.move = info.line[0]; if (job.stop) halt(); return; }
      job.move = done?.line[0]; job.over = true;
      if (!job.hold || job.stop) end(job.move);
    });
    worker.on("error", (e) => { console.error(e.message); process.exit(1); });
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
    uci: () => say(`id name Rafflesia ${globalThis.rafflesia.version}\nid author Massimiliano Canzi\nuciok`),
    isready: () => say("readyok"),
    ucinewgame: () => worker.postMessage({ clear: true }),
    position: (words) => { if (!job) position = positionOf(words); },
    go: (words) => {
      if (job) return;
      const white = (position.fen.split(" ")[1] !== "b") === (position.moves.length % 2 === 0), depth = words.indexOf("depth");
      job = { white, at: Date.now(), hold: words.includes("infinite") };
      worker.postMessage({ ...position, ...timeFor(words, white), ...(depth < 0 ? {} : { depth: Number(words[depth + 1]) || 1 }) });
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
  const { think, clear } = globalThis.rafflesia;
  parentPort.on("message", (order) => {
    if (order.clear) { clear(); return; }
    try { parentPort.postMessage({ done: think(order.fen, { ...order, tell: (info) => parentPort.postMessage({ info }) }) }); }
    catch (e) { parentPort.postMessage({ error: e.message }); }
  });
} else if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) {
  const engine = process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL("rafflesia.js", import.meta.url).href;
  await import(engine);
  listen(engine);
}
