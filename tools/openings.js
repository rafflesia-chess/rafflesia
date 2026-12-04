/** Balanced openings for tools/match.js, one on each line, made of well-known ones that the engine continues:
 *  node tools/openings.js tools/openings.txt --number 500 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { Chess } from "chess.js";
import { START, anyOf, checkNumbers } from "./kit.js";
import { think } from "../index.js";

const LINES = [
  "e4 e5 Nf3 Nc6 Bb5 a6", "e4 e5 Nf3 Nc6 Bc4 Bc5", "e4 e5 Nf3 Nf6", "e4 e5 Nc3 Nf6", "e4 c5 Nf3 d6 d4 cxd4",
  "e4 c5 Nf3 Nc6 d4 cxd4", "e4 c5 c3 Nf6", "e4 e6 d4 d5 Nc3 Nf6", "e4 e6 d4 d5 e5 c5", "e4 c6 d4 d5 Nc3 dxe4",
  "e4 d5 exd5 Qxd5", "e4 d6 d4 Nf6 Nc3 g6", "d4 d5 c4 e6 Nc3 Nf6", "d4 d5 c4 c6 Nf3 Nf6", "d4 d5 c4 dxc4 Nf3 Nf6",
  "d4 Nf6 c4 g6 Nc3 Bg7", "d4 Nf6 c4 g6 Nc3 d5", "d4 Nf6 c4 e6 Nc3 Bb4", "d4 Nf6 c4 e6 Nf3 b6", "d4 Nf6 c4 c5 d5 e6",
  "d4 f5 g3 Nf6", "c4 e5 Nc3 Nf6", "c4 c5 Nf3 Nf6", "Nf3 d5 g3 Nf6",
];
const LENGTH = 10, GLANCE = 8, LOOK = 12, NEAR = 15, EVEN = 40;

/** The score of a position in hundredths of a pawn, from White's side, or NaN when a mate is near. */
const scoreOf = (moves, depth) => think(START, { depth, moves, ms: Infinity })?.cp ?? NaN;

/** A well-known opening continued by good moves drawn at random, or null when it is not balanced. */
function opening() {
  const board = new Chess(), moves = anyOf(LINES).split(" ").map((san) => board.move(san).lan);
  while (moves.length < LENGTH) {
    const sign = board.turn() === "w" ? 1 : -1;
    const rated = board.moves({ verbose: true }).map(({ lan }) => ({ lan, score: sign * scoreOf([...moves, lan], GLANCE) })).filter(({ score }) => !Number.isNaN(score));
    const best = Math.max(...rated.map(({ score }) => score)), good = rated.filter(({ score }) => score >= best - NEAR);
    if (!good.length) return null;
    moves.push(board.move(anyOf(good).lan).lan);
  }
  return Math.abs(scoreOf(moves, LOOK)) <= EVEN ? { line: board.history().join(" "), position: board.fen().split(" ", 4).join(" ") } : null;
}

const { values, positionals: [file] } = parseArgs({ allowPositionals: true, options: { number: { type: "string", default: "500" } } });
if (!file) throw new Error("A file is needed: node tools/openings.js tools/openings.txt --number 500");
checkNumbers(values, ["number"]);
const found = new Map();
while (found.size < +values.number) { const next = opening(); if (next) found.set(next.position, next.line); }
writeFileSync(file, [...found.values()].join("\n") + "\n");
