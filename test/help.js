import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { START } from "../tools/kit.js";

export const pathOf = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
export const read = (file) => readFileSync(pathOf(file), "utf8");

/** What the source of an engine puts on globalThis, run in a context of its own, so nothing is kept from another engine. */
export const boxOf = (source) => { const box = { atob }; runInNewContext(source, box); return box; };

/** Runs a script of the repository to its end. */
export const run = (file, ...words) => spawnSync(process.execPath, [pathOf(file), ...words], { encoding: "utf8", timeout: 30000 });

/** Gives a piece of work the path of a file in a folder that is deleted afterwards. */
export function withFile(name, work) {
  const folder = mkdtempSync(join(tmpdir(), "rafflesia-"));
  try { return work(join(folder, name)); } finally { rmSync(folder, { recursive: true }); }
}

/** https://www.chessprogramming.org/Perft_Results */
export const COUNTS = [
  [START, 4, 197281],
  ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
  ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 5, 674624],
  ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", 4, 422333],
  ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62379],
  ["r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", 3, 89890],
];

/** The same position with the board turned around and the colours swapped. */
export function mirrored(fen) {
  const [pos, side, castle, ep] = fen.split(" "), swap = (s) => s.replace(/[a-z]/gi, (c) => (c < "a" ? c.toLowerCase() : c.toUpperCase()));
  return [swap(pos.split("/").reverse().join("/")), side === "w" ? "b" : "w", swap(castle), ep].join(" ");
}
