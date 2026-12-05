import { cpSync, mkdirSync, rmSync } from "node:fs";

const FILES = {
  "docs": ".",
  "rafflesia.js": "rafflesia.js",
  "clock.js": "clock.js",
  "logo.svg": "logo.svg",
  "node_modules/chess.js/dist/esm/chess.js": "chess.js",
  "node_modules/chess.js/LICENSE": "licences/chess.js.txt",
  "node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2": "fonts/unbounded.woff2",
  "node_modules/@fontsource-variable/unbounded/LICENSE": "licences/unbounded.txt",
  "node_modules/@fontsource-variable/onest/files/onest-latin-wght-normal.woff2": "fonts/onest.woff2",
  "node_modules/@fontsource-variable/onest/LICENSE": "licences/onest.txt",
};

rmSync("site", { recursive: true, force: true });
mkdirSync("site");
for (const [from, to] of Object.entries(FILES)) cpSync(from, `site/${to}`, { recursive: true });
