/** The weights of the evaluation, fitted to games that the engine plays against itself:
 *  node tools/tune.js play positions.txt --games 20000 --depth 6 --jobs 4
 *  node tools/tune.js fit positions.txt --steps 300
 *  The weights go only part of the way to the fitted ones: going all the way did not win games. */
import { createWriteStream, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { Chess } from "chess.js";
import { pointsOf } from "./match.js";
import { clear, evaluate, phases, think, weights } from "../index.js";

const ENGINE = new URL("../rafflesia.js", import.meta.url);
const RANDOM = 8, EVEN = 250, WON = 700, SURE = 4, LONGEST = 300, BELIEF = .5, PULL = 3e-10, NUDGE = 256, WAY = .5;
const START = new Chess().fen(), PIECES = " pnbrqk";

/** A game from a random opening: every quiet position with the score of its search, and White's points. */
function game(depth) {
  const board = new Chess(), moves = [], kept = [];
  clear();
  for (let i = 0; i < RANDOM && !board.isGameOver(); i++) {
    const all = board.moves({ verbose: true });
    moves.push(board.move(all[Math.floor(Math.random() * all.length)]).lan);
  }
  for (let sure = 0; !board.isGameOver() && moves.length < LONGEST;) {
    const { cp, mate, line } = think(START, { depth, moves });
    if (mate) return { kept, points: +(mate > 0) };
    if (moves.length === RANDOM && Math.abs(cp) > EVEN) return { kept: [] };
    sure = Math.abs(cp) > WON ? sure + 1 : 0;
    if (sure === SURE) return { kept, points: +(cp > 0) };
    const fen = board.fen(), quiet = !board.isCheck(), move = board.move(line[0]);
    if (quiet && !move.isCapture() && !move.isPromotion()) kept.push(`${fen};${cp}`);
    moves.push(move.lan);
  }
  return { kept, points: pointsOf(board) };
}

async function play(file, { games, depth, jobs }) {
  const out = createWriteStream(file);
  let left = games, count = 0;
  await Promise.all(Array.from({ length: jobs }, () => new Promise((done, failed) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { depth } });
    const next = () => (left-- > 0 ? worker.postMessage(0) : done(worker.terminate()));
    worker.on("error", failed);
    worker.on("message", ({ kept, points }) => {
      for (const line of kept) out.write(`${line};${points}\n`);
      count += kept.length;
      next();
    });
    next();
  })));
  await new Promise((done) => out.end(done));
  console.log(`${count} positions`);
}

const chance = (score, scale) => 1 / (1 + Math.exp(-score * scale));

/** The scale that turns scores into the points they lead to with the smallest error. */
export function scaleOf(scores, points) {
  const error = (scale) => scores.reduce((sum, s, i) => sum + (chance(s, scale) - points[i]) ** 2, 0);
  let low = 0, high = .02;
  while (high - low > 1e-6) {
    const a = low + (high - low) / 3, b = high - (high - low) / 3;
    if (error(a) < error(b)) high = b; else low = a;
  }
  return low;
}

/** The place of every weight apart from those of the squares: the list it is in and its index. */
export const others = () => Object.entries(weights).filter(([name]) => name !== "worth" && name !== "place")
  .flatMap(([, ends]) => ends.flatMap((end) => end.map((_, i) => [end, i])));

/** How much every weight counts in a position, seen from White. */
export function shareOf(fen) {
  const [rows, side] = fen.split(" "), sign = side === "w" ? 1 : -1, squares = [];
  let phase = 0, at = 0;
  for (const ch of rows.replaceAll("/", "")) {
    if (+ch) { at += +ch; continue; }
    const type = PIECES.indexOf(ch.toLowerCase()), white = ch !== ch.toLowerCase();
    phase += phases[type];
    squares.push((white ? 1 : -1) * ((type - 1) * 64 + (white ? at : at ^ 56) + 1));
    at++;
  }
  const score = evaluate(fen), rest = others().map(([end, i]) => {
    const was = end[i];
    end[i] += NUDGE;
    const more = evaluate(fen) - score;
    end[i] = was;
    return sign * Math.round(more / NUDGE * 1000) / 1000;
  });
  return { squares, middle: Math.min(24, phase) / 24, rest, score: sign * score };
}

/** The weights of the squares, for the middlegame and then the endgame, and after them all others. */
const listed = () => [...weights.place.flatMap((end, e) => end.slice(1).flatMap((squares, t) => squares.map((v) => v + weights.worth[e][t + 1]))),
  ...others().map(([end, i]) => end[i])];

/** Puts new weights in the place of the old ones, the worth of a piece being the mean of its squares. */
function settle(fitted) {
  weights.place.forEach((end, e) => end.slice(1).forEach((squares, t) => {
    const values = squares.map((_, i) => fitted[(e * 6 + t) * 64 + i]), used = t ? values : values.slice(8, 56);
    const worth = t === 5 ? 0 : Math.round(used.reduce((a, b) => a + b) / used.length);
    weights.worth[e][t + 1] = worth;
    squares.forEach((_, i) => { squares[i] = t || (i > 7 && i < 56) ? Math.round(values[i]) - worth : 0; });
  }));
  others().forEach(([end, i], k) => { end[i] = Math.round(fitted[768 + k] * 10) / 10; });
}

/** The table of a piece as the text that rafflesia.js unpacks. */
const pack = (squares) => squares.map((v) => {
  const nineties = Math.floor((v + 45) / 90);
  return (nineties < 0 ? "~" : "}").repeat(Math.abs(nineties)) + String.fromCharCode(v - 90 * nineties + 80);
}).join("");

/** The weights as they stand in rafflesia.js. */
function written() {
  const { place, ...rest } = weights;
  const lines = Object.entries(rest).map(([name, ends]) => `    ${name}: [${ends.map((end) => `[${end.join(", ")}]`).join(", ")}],\n`).join("");
  const tables = place.map((end) => `[\n${end.slice(1).map((squares) => `      ${JSON.stringify(pack(squares))},\n`).join("")}    ]`).join(", ");
  return `const WEIGHTS = {\n${lines}    place: [${tables}].map((end) => [[], ...end.map(unpack)]),\n  };`;
}

/** The source of the engine with the weights in their place. */
export const renewed = (source) => source.replace(/const WEIGHTS = \{[^]*?\n  \};/, () => written());

function fit(file, { steps }) {
  const lines = readFileSync(file, "utf8").trim().split("\n").map((line) => line.split(";"));
  const n = lines.length, train = Math.floor(n * .9), count = others().length, size = 768 + count;
  const pieces = new Int16Array(n * 32), middle = new Float32Array(n), rest = new Float32Array(n * count), scores = new Float64Array(n);
  lines.forEach(([fen], i) => {
    const share = shareOf(fen);
    pieces.set(share.squares, i * 32); middle[i] = share.middle; rest.set(share.rest, i * count); scores[i] = share.score;
  });
  const points = Float64Array.from(lines, (l) => +l[2]), searched = Float64Array.from(lines, (l) => +l[1]);
  const scale = scaleOf(scores, points), deep = scaleOf(searched, points);
  const aim = points.map((p, i) => BELIEF * p + (1 - BELIEF) * chance(searched[i], deep));
  const first = Float64Array.from(listed()), now = first.slice(), slope = new Float64Array(size), mean = new Float64Array(size), spread = new Float64Array(size);

  const scoreOf = (i) => {
    let mg = 0, eg = 0, more = 0;
    for (let j = i * 32, end = j + 32; j < end && pieces[j]; j++) {
      const p = pieces[j], s = p > 0 ? 1 : -1, at = p * s - 1;
      mg += s * now[at]; eg += s * now[384 + at];
    }
    for (let k = 0; k < count; k++) more += now[768 + k] * rest[i * count + k];
    return mg * middle[i] + eg * (1 - middle[i]) + more;
  };
  const errorOf = (from, to) => { let sum = 0; for (let i = from; i < to; i++) sum += (chance(scoreOf(i), scale) - aim[i]) ** 2; return sum / (to - from); };
  const report = (step) => console.log(`step ${step}: error ${errorOf(0, train).toFixed(6)}, on positions not fitted ${errorOf(train, n).toFixed(6)}`);

  console.log(`${n} positions, ${size} weights, scale ${scale.toFixed(5)}`);
  report(0);
  for (let step = 1; step <= steps; step++) {
    slope.fill(0);
    for (let i = 0; i < train; i++) {
      const c = chance(scoreOf(i), scale), g = (c - aim[i]) * c * (1 - c) * 2 * scale / train;
      for (let j = i * 32, end = j + 32; j < end && pieces[j]; j++) {
        const p = pieces[j], s = p > 0 ? g : -g, at = Math.abs(p) - 1;
        slope[at] += s * middle[i]; slope[384 + at] += s * (1 - middle[i]);
      }
      for (let k = 0; k < count; k++) slope[768 + k] += g * rest[i * count + k];
    }
    for (let k = 0; k < size; k++) {
      const g = slope[k] + PULL * (now[k] - first[k]);
      mean[k] = .9 * mean[k] + .1 * g; spread[k] = .999 * spread[k] + .001 * g * g;
      now[k] -= mean[k] / (1 - .9 ** step) / (Math.sqrt(spread[k] / (1 - .999 ** step)) + 1e-12);
    }
    if (step % 50 === 0) report(step);
  }
  settle(now.map((v, k) => first[k] + WAY * (v - first[k])));
  writeFileSync(ENGINE, renewed(readFileSync(ENGINE, "utf8")));
}

async function main() {
  const { values, positionals: [order, file] } = parseArgs({
    allowPositionals: true,
    options: {
      games: { type: "string", default: "20000" }, depth: { type: "string", default: "6" }, jobs: { type: "string", default: "4" },
      steps: { type: "string", default: "300" },
    },
  });
  const run = { play, fit }[order];
  if (!run || !file) throw new Error("What to do and a file are needed: node tools/tune.js play positions.txt, then node tools/tune.js fit positions.txt");
  await run(file, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, +value])));
}

if (!isMainThread) parentPort.on("message", () => parentPort.postMessage(game(workerData.depth)));
else if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) await main();
