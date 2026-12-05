import { cpSync, mkdirSync, rmSync } from "node:fs";

const FILES = {
  "docs": ".",
  "rafflesia.js": "rafflesia.js",
  "clock.js": "clock.js",
  "logo.svg": "logo.svg",
  "node_modules/chess.js/dist/esm/chess.js": "chess.js",
  "node_modules/chess.js/LICENSE": "licences/chess.js.txt",
  "node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2": "fonts/fraunces.woff2",
  "node_modules/@fontsource-variable/fraunces/LICENSE": "licences/fraunces.txt",
  "node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2": "fonts/figtree.woff2",
  "node_modules/@fontsource-variable/figtree/LICENSE": "licences/figtree.txt",
};

rmSync("site", { recursive: true, force: true });
mkdirSync("site");
for (const [from, to] of Object.entries(FILES)) cpSync(from, `site/${to}`, { recursive: true });
