/** A match between two UCI engines, both colours of every opening in openings.txt, from the first line on:
 *  node tools/match.js "node uci.js" "node uci.js old.js" --ms 100 --games 48 --jobs 4 --option "UCI_Elo=1800"
 *  With --clock 120+1 each side has 120 seconds for the game and 1 more for each move, in place of the time a move.
 *  With --gain 10 the match ends as soon as it is clear whether the first engine is 10 Elo stronger or not stronger at all. */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { Chess } from "chess.js";
import { checkNumbers, isStarted, openings } from "./kit.js";

const LONGEST = 400, PATIENCE = 180000, EARLY = 50, CLEAR = Math.log(19);

/** The difference in rating that a score from 0 to 1 stands for. */
export const eloOf = (score) => -400 * Math.log10(1 / score - 1) || 0;

/** The mean score of a game and the variance of that mean. pairs: how often the two games of an opening gave 0, 0.5, 1, 1.5 and 2 points. */
function meanOf(pairs) {
  const n = pairs.reduce((a, b) => a + b), score = pairs.reduce((sum, times, i) => sum + times * i / 4, 0) / n;
  return { n, score, variance: pairs.reduce((sum, times, i) => sum + times * (i / 4 - score) ** 2, 0) / n / n };
}

/** The score of the first engine, the difference in rating and its 95 % interval. */
export function resultOf(pairs) {
  const { score, variance } = meanOf(pairs), error = 1.96 * Math.sqrt(variance);
  return { score, elo: eloOf(score), from: eloOf(Math.max(0, score - error)), to: eloOf(Math.min(1, score + error)) };
}

/** Whether the first engine is stronger by a gain in Elo (true) or not stronger (false), each wrong in 5 % of matches, or null while that is open.
 *  It is Wald's sequential probability ratio test, with the scores of the pairs taken as normally distributed. */
export function verdictOf(pairs, gain) {
  const { n, score, variance } = meanOf(pairs), aim = 1 / (1 + 10 ** (-gain / 400));
  const ratio = (aim - .5) * (2 * score - aim - .5) / 2 / variance;
  return n < EARLY || !(Math.abs(ratio) >= CLEAR) ? null : ratio > 0;
}

/** The milliseconds for a game and for each move of a clock written as "120+1", in seconds. */
export function clockOf(text) {
  const [start, more] = (/^(\d*\.?\d+)(?:\+(\d*\.?\d+))?$/.exec(text) ?? []).slice(1).map((s) => Math.round((s ?? 0) * 1000));
  if (!start) throw new Error(`Not a clock such as 120+1: ${text}`);
  return { start, more };
}

/** An engine started by a command, asked over UCI. */
function open(command, options = []) {
  const [file, ...args] = command.split(" "), child = spawn(file, args, { stdio: ["pipe", "pipe", "inherit"] });
  child.stdin.on("error", () => {});
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const tell = (text) => child.stdin.write(text + "\n");
  async function until(start) {
    const silent = setTimeout(() => child.kill(), PATIENCE);
    for (;;) {
      const { value, done } = await lines.next();
      if (done || value.startsWith(start)) clearTimeout(silent);
      if (done) throw new Error(`${command} has stopped or does not answer`);
      if (value.startsWith(start)) return value;
    }
  }
  return {
    async ready() {
      tell("uci"); await until("uciok");
      for (const option of options) { const [name, value] = option.split("="); tell(`setoption name ${name} value ${value}`); }
      tell("isready"); await until("readyok");
    },
    async fresh() { tell("ucinewgame"); tell("isready"); await until("readyok"); },
    async move(moves, time) {
      tell(`position startpos moves ${moves.join(" ")}`); tell(`go ${time}`);
      return (await until("bestmove")).split(" ")[1];
    },
    close: () => tell("quit"),
  };
}

/** White's points in a game that is over, or stopped as a draw. */
export const pointsOf = (board) => (board.isCheckmate() ? +(board.turn() === "b") : .5);

/** Plays a game from an opening and gives White's points: 1, 0.5 or 0. The time is { ms } for each move, or a clock. An engine without a move gives up. tell: called with the engine that loses on time. */
export async function game(white, black, opening, { ms, start, more }, tell) {
  const left = { w: start, b: start }, words = () => (start ? `wtime ${Math.ceil(left.w)} btime ${Math.ceil(left.b)} winc ${more} binc ${more}` : `movetime ${ms}`);
  const board = new Chess(), moves = opening.map((san) => board.move(san).lan);
  await Promise.all([white.fresh(), black.fresh()]);
  while (!board.isGameOver() && moves.length < LONGEST) {
    const side = board.turn(), from = performance.now(), move = await (side === "w" ? white : black).move(moves, words());
    left[side] -= performance.now() - from;
    if (left[side] < 0) { tell?.(side === "w" ? white : black); return +(side === "b"); }
    if (!move) return +(side === "b");
    left[side] += more;
    try { board.move(move); } catch { throw new Error(`${move} is not legal in ${board.fen()}`); }
    moves.push(move);
  }
  return pointsOf(board);
}

/** Plays an opening with both colours and gives the points of the first engine in each game. */
export const pairOf = async (both, ...rest) => [await game(...both, ...rest), 1 - await game(...both.toReversed(), ...rest)];

async function main() {
  const { values, positionals: [first, second] } = parseArgs({
    allowPositionals: true,
    options: {
      ms: { type: "string", default: "100" }, clock: { type: "string" }, games: { type: "string", default: "48" }, gain: { type: "string" }, jobs: { type: "string", default: "4" },
      option: { type: "string", multiple: true, default: [] },
    },
  });
  if (!second) throw new Error('Two engines are needed: node tools/match.js "node uci.js" "node uci.js old.js"');
  checkNumbers(values, ["ms", "games", "gain", "jobs"]);
  const time = values.clock === undefined ? { ms: +values.ms } : clockOf(values.clock);
  const lines = openings();
  const tally = { win: 0, draw: 0, loss: 0 }, pairs = [0, 0, 0, 0, 0], late = [0, 0], most = Math.ceil(values.games / 2);
  let begun = 0, broken = 0, verdict = null;
  await Promise.all(Array.from({ length: +values.jobs }, async () => {
    const start = async () => { const both = [open(first), open(second, values.option)]; await Promise.all(both.map((e) => e.ready())); return both; };
    const end = (both) => both.forEach((e) => e.close());
    let both = await start();
    while (begun < most && verdict === null) {
      const opening = lines[begun++ % lines.length], slow = [], overdue = (engine) => slow.push(both.indexOf(engine));
      try {
        const points = await pairOf(both, opening, time, overdue);
        for (const p of points) tally[p === .5 ? "draw" : p ? "win" : "loss"]++;
        for (const i of slow) late[i]++;
        pairs[2 * (points[0] + points[1])]++;
        if (values.gain) verdict ??= verdictOf(pairs, +values.gain);
      } catch (e) {
        broken++;
        console.error(`A game was broken off: ${e.message}`);
        end(both);
        both = await start();
      }
    }
    end(both);
  }));
  if (broken) console.log(`${broken} pairs of games broken off and not counted`);
  if (broken === begun) return;
  const { score, elo, from, to } = resultOf(pairs);
  console.log(`${first} against ${second} ${values.option.join(" ")}`);
  console.log(`${tally.win} wins, ${tally.draw} draws, ${tally.loss} losses: ${(score * 100).toFixed(1)} %, ${elo.toFixed(0)} Elo (${from.toFixed(0)} to ${to.toFixed(0)})`);
  if (time.start) console.log(`Lost on time: ${late.join(" and ")}`);
  if (values.gain) console.log(verdict === null ? "Not clear after all games" : verdict ? `Stronger: ${values.gain} Elo fit better than 0` : `Not stronger: 0 Elo fit better than ${values.gain}`);
}

if (isStarted(import.meta.filename)) await main();
