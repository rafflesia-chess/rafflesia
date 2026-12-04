/** What the tools share. */
import { readFileSync, realpathSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { Chess } from "chess.js";

export const START = new Chess().fen();
export const anyOf = (list) => list[Math.floor(Math.random() * list.length)];
/** A game counts as decided once the score, in hundredths of a pawn, has been above WON in SURE searches in a row. */
export const WON = 700, SURE = 4;

/** Whether a script was started itself, not imported by another one. */
export const isStarted = (file) => Boolean(process.argv[1]) && file === realpathSync(process.argv[1]);

/** The openings of openings.txt, each a list of moves. */
export const openings = () => readFileSync(new URL("openings.txt", import.meta.url), "utf8").trim().split("\n").map((line) => line.split(" "));

/** Stops when a setting that is given is not a number above 0. */
export function checkNumbers(values, names) {
  for (const name of names) if (values[name] !== undefined && !(+values[name] > 0)) throw new Error(`Not a number above 0 for --${name}: ${values[name]}`);
}

/** Runs a script in several workers until next() has no more orders. take: called with each answer and its order. */
export const crew = (script, jobs, next, take) => Promise.all(Array.from({ length: jobs }, () => new Promise((done, failed) => {
  const worker = new Worker(new URL(script));
  let order;
  const give = () => { order = next(); if (order === undefined) done(worker.terminate()); else worker.postMessage(order); };
  worker.on("error", failed);
  worker.on("message", (answer) => { take(answer, order); give(); });
  give();
})));
