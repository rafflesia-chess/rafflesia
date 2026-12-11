/** What the tools share. */
import { readFileSync, realpathSync } from "node:fs";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { Chess } from "chess.js";

export const START = new Chess().fen();
export const anyOf = (list) => list[Math.floor(Math.random() * list.length)];
/** A game counts as decided once the score, in hundredths of a pawn, has been above WON in SURE searches in a row. */
export const WON = 700, SURE = 4;
/** The pieces as FEN writes them, each at the number the engine gives its type. */
export const PIECES = " pnbrqk";

/** The chance of winning that a score stands for, from 0 to 1. */
export const chance = (score, scale) => 1 / (1 + Math.exp(-score * scale));

/** The mean squared difference between the chances that scores stand for and the points they led to, over the positions from to to.
 *  score: gives the score of position i. */
export function errorOf(score, points, scale, from = 0, to = points.length) {
  let sum = 0;
  for (let i = from; i < to; i++) sum += (chance(score(i), scale) - points[i]) ** 2;
  return sum / (to - from);
}

/** The scale that turns scores into the points they lead to with the smallest error. */
export function scaleOf(scores, points) {
  const error = (scale) => errorOf((i) => scores[i], points, scale);
  let low = 0, high = .02;
  while (high - low > 1e-6) {
    const a = low + (high - low) / 3, b = high - (high - low) / 3;
    if (error(a) < error(b)) high = b; else low = a;
  }
  return low;
}

/** Whether the side to move on a chess.js board is not in check, and its move, written as e2e4, neither captures nor promotes.
 *  A king that castles onto its own rook, as in Chess960, does not capture. */
export function isQuiet(board, move) {
  const from = board.get(move.slice(0, 2)), to = board.get(move.slice(2, 4));
  return !board.isCheck() && move.length < 5 && !(to && to.color !== from.color) && !(from.type === "p" && move[0] !== move[2]);
}

/** Whether a script was started itself, not imported by another one. */
export const isStarted = (file) => Boolean(process.argv[1]) && file === realpathSync(process.argv[1]);

/** The openings of openings.txt, each a list of moves. */
export const openings = () => readFileSync(new URL("openings.txt", import.meta.url), "utf8").trim().split("\n").map((line) => line.split(" "));

/** Stops when a setting that is given is not a number above 0. */
export function checkNumbers(values, names) {
  for (const name of names) if (values[name] !== undefined && !(+values[name] > 0)) throw new Error(`Not a number above 0 for --${name}: ${values[name]}`);
}

/** Starts a tool: in a worker it answers every order with work(order), and started itself it runs main(). */
export async function begin(file, work, main) {
  if (!isMainThread) {
    parentPort.on("message", async (order) => {
      const answer = await work(order);
      parentPort.postMessage(answer, ArrayBuffer.isView(answer) ? [answer.buffer] : []);
    });
  } else if (isStarted(file)) await main();
}

/** Runs a script in several workers until next() has no more orders; next() may also give a promise of one. take: called with each answer and its order. */
export const crew = (script, jobs, next, take) => Promise.all(Array.from({ length: jobs }, () => new Promise((done, failed) => {
  const worker = new Worker(new URL(script));
  let order;
  const give = () => Promise.resolve(next()).then((o) => { order = o; if (order === undefined) done(worker.terminate()); else worker.postMessage(order); }, failed);
  worker.on("error", failed);
  worker.on("message", (answer) => { take(answer, order); give(); });
  give();
})));
