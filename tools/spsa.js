/** The numbers of the search, tuned by games between slightly changed versions of the engine:
 *  node tools/spsa.js numbers.json --games 40000 --ms 100 --jobs 4
 *  The file keeps the numbers reached, and a run with a file that exists goes on from there. At the end they are written into rafflesia.js.
 *  Both versions think for the whole time of a move, so none gains by stopping later than the other. */
// Simultaneous perturbation stochastic approximation (James Spall), https://www.chessprogramming.org/SPSA
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort } from "node:worker_threads";
import { START, SURE, WON, anyOf, checkNumbers, crew, isStarted, openings } from "./kit.js";
import { pairOf } from "./match.js";

/** Where the numbers are in rafflesia.js, each a #, and how far each is changed at the end of the tuning. */
const PLACES = [
  ["|| P] + # < alpha", 30],
  ["stand - # * (depth - +better) >= beta", 12],
  ["stand + # * depth < alpha", 40],
  ["(depth - # - depth * # - Math.min(3, (stand - beta) / #))", .4, .04, 40],
  ["(better ? # + depth * depth : # + depth * depth * #)", 1, .5, .1],
  ["stand + # + # * depth <= alpha", 25, 20],
  ["ttScore[slot] - # * depth | 0", .5],
  ["Math.log(legal) / # + (narrow ? # : 0) - (worked[index] + replies[last | index]) / #", .2, .2, 2000],
  ["Math.min(#, # * depth * depth)", 300, 4],
  ["low = #, high = #", 1.5, 1.5],
].map(([text, ...steps]) => ({ text, steps, pattern: new RegExp(text.replace(/[^\w\s#]/g, "\\$&").replaceAll("#", "(\\d*\\.?\\d+)"), "g") }));
const STEPS = PLACES.flatMap(({ steps }) => steps);
const GAIN = .01, SAVED = 50, LEAST = 3;

/** The numbers of the search in the source of the engine. */
export const numbersOf = (source) => PLACES.flatMap(({ text, pattern }) => {
  const found = [...source.matchAll(pattern)];
  if (found.length !== 1) throw new Error(`Found ${found.length} times in the engine, not once: ${text}`);
  return found[0].slice(1).map(Number);
});

const short = (number) => String(+number.toPrecision(3)).replace(/^0\./, ".");

/** The source of the engine with other numbers, each with three digits. */
export function withNumbers(source, numbers) {
  let at = 0;
  return PLACES.reduce((text, place) => text.replace(place.pattern, () => place.text.replace(/#/g, () => short(numbers[at++]))), source);
}

/** The numbers moved in the direction of the signs, by a part of their steps, but never below a third of the first ones. */
const moved = ({ first, now }, signs, part) => now.map((v, i) => Math.max(first[i] / LEAST, v + signs[i] * STEPS[i] * part));

/** How far the numbers are changed for a pair of games, and how far they follow its result. Both become smaller from pair to pair. */
const reachOf = (pair, pairs) => (pairs / (pair + 1)) ** .101;
const gainOf = (pair, pairs) => GAIN * (1.1 * pairs / (pair + 1 + .1 * pairs)) ** .602;

/** The numbers of the two versions that play a pair of games. */
export const versionsOf = (state, signs, pairs) => [1, -1].map((way) => moved(state, signs, way * reachOf(state.begun, pairs)));

/** The numbers after a pair of games in which the first version got some of the 2 points. */
export const learned = (state, { signs, pair }, points, pairs) => moved(state, signs, gainOf(pair, pairs) * (points - 1) / reachOf(pair, pairs));

/** An engine made of its source, for game(). It gives up a lost game. */
function engineOf(source, ms) {
  const page = {};
  new Function("globalThis", source)(page);
  const { think, clear } = page.rafflesia;
  let lost = 0;
  return {
    fresh() { clear(); lost = 0; },
    move(moves) {
      const { cp, mate, line } = think(START, { ms, aim: Infinity, moves }), score = (mate ? mate * Infinity : cp) * (moves.length % 2 ? -1 : 1);
      lost = score < -WON ? lost + 1 : 0;
      return lost < SURE ? line[0] : null;
    },
  };
}

/** What a file keeps of a tuning, or the start of a new one when there is no file. */
function stateOf(file, first) {
  if (!existsSync(file)) return { done: 0, first, now: first };
  try {
    const state = JSON.parse(readFileSync(file, "utf8"));
    if (state.done >= 0 && [state.first, state.now].every((list) => list.length === first.length && list.every(Number.isFinite))) return state;
  } catch {}
  throw new Error(`Not the numbers of this engine: ${file}`);
}

async function main() {
  const { values, positionals: [file] } = parseArgs({
    allowPositionals: true,
    options: {
      games: { type: "string", default: "40000" }, ms: { type: "string", default: "100" }, jobs: { type: "string", default: "4" },
      engine: { type: "string", default: fileURLToPath(new URL("../rafflesia.js", import.meta.url)) },
    },
  });
  if (!file) throw new Error("A file for the numbers is needed: node tools/spsa.js numbers.json");
  checkNumbers(values, ["games", "ms", "jobs"]);
  const source = readFileSync(values.engine, "utf8"), first = numbersOf(source), pairs = Math.ceil(values.games / 2), lines = openings();
  const state = stateOf(file, first);
  state.begun = state.done;
  const save = () => { writeFileSync(`${file}.new`, JSON.stringify({ done: state.done, first: state.first, now: state.now })); renameSync(`${file}.new`, file); };
  await crew(import.meta.url, +values.jobs, () => {
    if (state.begun >= pairs) return undefined;
    const signs = STEPS.map(() => anyOf([1, -1])), sources = versionsOf(state, signs, pairs).map((numbers) => withNumbers(source, numbers));
    return { pair: state.begun++, signs, sources, opening: anyOf(lines), ms: +values.ms };
  }, (points, order) => {
    state.now = learned(state, order, points, pairs);
    if (++state.done % SAVED === 0) { save(); console.log(`${2 * state.done} games: ${state.now.map(short).join(" ")}`); }
  });
  save();
  writeFileSync(values.engine, withNumbers(readFileSync(values.engine, "utf8"), state.now));
  let at = 0;
  for (const { text, steps } of PLACES) console.log(`${text}: ${steps.map(() => `${short(state.first[at])} to ${short(state.now[at++])}`).join(", ")}`);
}

if (!isMainThread) {
  parentPort.on("message", async ({ sources, opening, ms }) => {
    const [a, b] = await pairOf(sources.map((source) => engineOf(source, ms)), opening, { ms });
    parentPort.postMessage(a + b);
  });
} else if (isStarted(import.meta.filename)) await main();
