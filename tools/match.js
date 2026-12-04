/** A match between two UCI engines, both colours of every opening:
 *  node tools/match.js "node uci.js" "node uci.js old.js" --ms 100 --rounds 1 --jobs 4 --option "UCI_Elo=1800" */
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { Chess } from "chess.js";

const OPENINGS = [
  "e4 e5 Nf3 Nc6 Bb5 a6", "e4 e5 Nf3 Nc6 Bc4 Bc5", "e4 e5 Nf3 Nf6", "e4 e5 Nc3 Nf6", "e4 c5 Nf3 d6 d4 cxd4",
  "e4 c5 Nf3 Nc6 d4 cxd4", "e4 c5 c3 Nf6", "e4 e6 d4 d5 Nc3 Nf6", "e4 e6 d4 d5 e5 c5", "e4 c6 d4 d5 Nc3 dxe4",
  "e4 d5 exd5 Qxd5", "e4 d6 d4 Nf6 Nc3 g6", "d4 d5 c4 e6 Nc3 Nf6", "d4 d5 c4 c6 Nf3 Nf6", "d4 d5 c4 dxc4 Nf3 Nf6",
  "d4 Nf6 c4 g6 Nc3 Bg7", "d4 Nf6 c4 g6 Nc3 d5", "d4 Nf6 c4 e6 Nc3 Bb4", "d4 Nf6 c4 e6 Nf3 b6", "d4 Nf6 c4 c5 d5 e6",
  "d4 f5 g3 Nf6", "c4 e5 Nc3 Nf6", "c4 c5 Nf3 Nf6", "Nf3 d5 g3 Nf6",
].map((line) => line.split(" "));
const LONGEST = 400, PATIENCE = 60000;

/** The difference in rating that a score from 0 to 1 stands for. */
export const eloOf = (score) => -400 * Math.log10(1 / score - 1) || 0;

/** The score, the difference in rating and its 95 % interval, for the wins, draws and losses of the first engine. */
export function resultOf({ win, draw, loss }) {
  const n = win + draw + loss, score = (win + draw / 2) / n;
  const error = 1.96 * Math.sqrt((win * (1 - score) ** 2 + draw * (.5 - score) ** 2 + loss * score ** 2) / n / n);
  return { score, elo: eloOf(score), from: eloOf(Math.max(0, score - error)), to: eloOf(Math.min(1, score + error)) };
}

/** An engine started by a command, asked over UCI. */
function open(command, options = []) {
  const [file, ...args] = command.split(" "), child = spawn(file, args, { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const tell = (text) => child.stdin.write(text + "\n");
  async function until(start) {
    const silent = setTimeout(() => child.kill(), PATIENCE);
    for (;;) {
      const { value, done } = await lines.next();
      if (done) throw new Error(`${command} has stopped or does not answer`);
      if (value.startsWith(start)) { clearTimeout(silent); return value; }
    }
  }
  return {
    async ready() {
      tell("uci"); await until("uciok");
      for (const option of options) { const [name, value] = option.split("="); tell(`setoption name ${name} value ${value}`); }
      tell("isready"); await until("readyok");
    },
    async fresh() { tell("ucinewgame"); tell("isready"); await until("readyok"); },
    async move(moves, ms) {
      tell(`position startpos moves ${moves.join(" ")}`); tell(`go movetime ${ms}`);
      return (await until("bestmove")).split(" ")[1];
    },
    close: () => tell("quit"),
  };
}

/** White's points in a game that is over, or stopped as a draw. */
export const pointsOf = (board) => (board.isCheckmate() ? +(board.turn() === "b") : .5);

/** Plays a game from an opening and gives White's points: 1, 0.5 or 0. */
async function game(white, black, opening, ms) {
  const board = new Chess(), moves = opening.map((san) => board.move(san).lan);
  await Promise.all([white.fresh(), black.fresh()]);
  while (!board.isGameOver() && moves.length < LONGEST) {
    const side = board.turn(), move = await (side === "w" ? white : black).move(moves, ms);
    try { board.move(move); } catch { throw new Error(`${move} is not legal in ${board.fen()}`); }
    moves.push(move);
  }
  return pointsOf(board);
}

async function main() {
  const { values, positionals: [first, second] } = parseArgs({
    allowPositionals: true,
    options: {
      ms: { type: "string", default: "100" }, rounds: { type: "string", default: "1" }, jobs: { type: "string", default: "4" },
      option: { type: "string", multiple: true, default: [] },
    },
  });
  if (!second) throw new Error('Two engines are needed: node tools/match.js "node uci.js" "node uci.js old.js"');
  const tally = { win: 0, draw: 0, loss: 0 };
  const games = Array.from({ length: +values.rounds }, () => OPENINGS.flatMap((o) => [[o, true], [o, false]])).flat();
  await Promise.all(Array.from({ length: +values.jobs }, async () => {
    const a = open(first), b = open(second, values.option);
    await Promise.all([a.ready(), b.ready()]);
    for (let next; (next = games.pop());) {
      const [opening, white] = next, points = await game(white ? a : b, white ? b : a, opening, +values.ms);
      tally[points === .5 ? "draw" : (points === 1) === white ? "win" : "loss"]++;
    }
    a.close(); b.close();
  }));
  const { score, elo, from, to } = resultOf(tally);
  console.log(`${first} against ${second} ${values.option.join(" ")}`);
  console.log(`${tally.win} wins, ${tally.draw} draws, ${tally.loss} losses: ${(score * 100).toFixed(1)} %, ${elo.toFixed(0)} Elo (${from.toFixed(0)} to ${to.toFixed(0)})`);
}

if (process.argv[1] && import.meta.filename === realpathSync(process.argv[1])) await main();
