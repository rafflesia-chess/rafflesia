import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const pathOf = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
export const read = (file) => readFileSync(pathOf(file), "utf8");

/** Runs a script of the repository to its end. */
export const run = (file, ...words) => spawnSync(process.execPath, [pathOf(file), ...words], { encoding: "utf8", timeout: 30000 });

/** Gives a piece of work the path of a file in a folder that is deleted afterwards. */
export function withFile(name, work) {
  const folder = mkdtempSync(join(tmpdir(), "rafflesia-"));
  try { return work(join(folder, name)); } finally { rmSync(folder, { recursive: true }); }
}
