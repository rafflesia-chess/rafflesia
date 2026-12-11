/** A neural network in place of the evaluation, trained on positions that Stockfish evaluated for Lichess
 *  (https://database.lichess.org/, CC0):
 *  node tools/net.js prepare lichess_db_eval.jsonl.zst positions.bin --jobs 13
 *  node tools/net.js train positions.bin --hidden 128 --passes 10 --jobs 13
 *  node tools/net.js build
 *  The training writes net.js after every pass that lowers the error of the rounded net on the positions held back,
 *  and build joins it with rafflesia.js into rafflesia-net.js.
 *  A position takes 32 bytes: the squares with a piece, a bit each; the pieces in the order of their squares, four bits each;
 *  Stockfish's score and that of the evaluation without the net, both from White's side; and the side to move. */
import { closeSync, createReadStream, openSync, readFileSync, readSync, statSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createZstdDecompress } from "node:zlib";
import { Chess } from "chess.js";
import { PIECES, begin, chance, checkNumbers, crew, errorOf, isQuiet, scaleOf } from "./kit.js";
import { evaluate } from "../index.js";

const SIZE = 32, PART = 1 << 23, HELD = 100, WIDTH = 400, BATCH = 16384, CHECKED = 1 << 16, RATE = 1e-3, LOW = .1, TOP = 64, LIMIT = 127 / TOP;
const ROOT = new URL("../", import.meta.url), MAX = 1 << 30;

/** Every quiet position of a piece of the file, with the score of its deepest evaluation: not in check, the best move no capture or promotion, no mate,
 *  and at most 32 pieces. */
function positionsOf(text) {
  const lines = text.split("\n"), out = new Uint8Array(lines.length * SIZE), words = new Int16Array(out.buffer);
  let n = 0;
  for (const line of lines) {
    try {
      const { fen, evals } = JSON.parse(line), { cp, line: moves } = evals.reduce((a, b) => (b.depth > a.depth ? b : a)).pvs[0];
      if (cp === undefined) continue;
      const full = `${fen} 0 1`, board = new Chess(full), squares = board.board().flat();
      if (!isQuiet(board, moves.split(" ")[0]) || squares.filter(Boolean).length > 32) continue;
      const at = n * SIZE, side = +(board.turn() === "b"), plain = evaluate(full);
      let k = 0;
      squares.forEach((piece, i) => {
        if (!piece) return;
        out[at + (i >> 3)] |= 1 << (i & 7);
        out[at + 8 + (k >> 1)] |= ((piece.color === "b") << 3 | PIECES.indexOf(piece.type)) << (k & 1) * 4;
        k++;
      });
      words[at / 2 + 12] = Math.max(-32000, Math.min(32000, cp));
      words[at / 2 + 13] = side ? -plain : plain;
      out[at + 28] = side;
      n++;
    } catch {}
  }
  return out.slice(0, n * SIZE);
}

async function prepare(file, out, { jobs }) {
  const chunks = createReadStream(null, { fd: openSync(file) }).pipe(createZstdDecompress())[Symbol.asyncIterator](), into = openSync(out, "w");
  let rest = Buffer.alloc(0), queue = Promise.resolve(), count = 0, shown = 0;
  const part = async () => {
    const parts = [rest];
    let length = rest.length;
    for (let next; length < PART && !(next = await chunks.next()).done;) { parts.push(next.value); length += next.value.length; }
    const text = Buffer.concat(parts), cut = text.lastIndexOf(10) + 1 || text.length;
    rest = text.subarray(cut);
    return cut ? { text: text.toString("utf8", 0, cut) } : undefined;
  };
  await crew(import.meta.url, jobs, () => (queue = queue.then(part)), (positions) => {
    writeSync(into, positions);
    count += positions.length / SIZE;
    if (count - shown >= 1e7) { shown = count; console.log(`${count} positions`); }
  });
  closeSync(into);
  console.log(`${count} positions`);
}

const white = new Int32Array(SIZE), black = new Int32Array(SIZE), views = [[white, black], [black, white]];
/** The inputs of a position for both sides, each a piece of a colour on a square, seen from that side; gives their number. */
function inputsOf(bytes, at) {
  let k = 0;
  for (let i = 0; i < 64; i++) {
    if (!(bytes[at + (i >> 3)] >> (i & 7) & 1)) continue;
    const code = bytes[at + 8 + (k >> 1)] >> (k & 1) * 4 & 15, w = code >> 3, t = (code & 7) - 1;
    white[k] = (w * 6 + t) * 64 + i; black[k++] = ((w ^ 1) * 6 + t) * 64 + (i ^ 56);
  }
  return k;
}

/** Where the parts of a net with h hidden neurons begin in its list of numbers: the first layer, its biases, the last layer, its bias, and the end. */
export const partsOf = (h) => ({ biases: 768 * h, last: 769 * h, bias: 771 * h, size: 771 * h + 1 });
const aimOf = (cp, side) => chance(side ? -cp : cp, 1 / WIDTH);

/** The squared error of a net on some positions; with grads, also how the error changes with each number, its slopes, added up in slot. */
function slopesOf({ data, list, numbers, grads, from, to, slot, hidden, batch }) {
  const bytes = new Uint8Array(data), words = new Int16Array(data), order = new Uint32Array(list), w = new Float32Array(numbers);
  const { biases, last, bias, size } = partsOf(hidden), g = grads && new Float32Array(grads, slot * size * 4, size).fill(0);
  const sums = new Float32Array(2 * hidden), outs = new Float32Array(2 * hidden), slopes = new Float32Array(2 * hidden);
  let error = 0;
  for (let n = from; n < to; n++) {
    const at = order[n] * SIZE, count = inputsOf(bytes, at), side = bytes[at + 28], sides = views[side];
    sums.set(w.subarray(biases, last), 0); sums.set(w.subarray(biases, last), hidden);
    sides.forEach((inputs, s) => { for (let k = 0; k < count; k++) for (let r = inputs[k] * hidden, j = s * hidden, end = j + hidden; j < end; j++, r++) sums[j] += w[r]; });
    let y = w[bias];
    for (let j = 0; j < 2 * hidden; j++) { const c = outs[j] = Math.min(1, Math.max(0, sums[j])); y += c * c * w[last + j]; }
    const sure = chance(y, 1), miss = sure - aimOf(words[at / 2 + 12], side);
    error += miss * miss;
    if (!g) continue;
    const e = 2 * miss * sure * (1 - sure) / batch;
    g[bias] += e;
    for (let j = 0; j < 2 * hidden; j++) {
      const c = outs[j];
      g[last + j] += e * c * c;
      slopes[j] = c > 0 && c < 1 ? 2 * e * c * w[last + j] : 0;
      g[biases + j % hidden] += slopes[j];
    }
    sides.forEach((inputs, s) => { for (let k = 0; k < count; k++) for (let r = inputs[k] * hidden, j = s * hidden, end = j + hidden; j < end; j++, r++) g[r] += slopes[j]; });
  }
  return error;
}

/** Works through the steps of a plan in workers: each step is a list of orders, and the plan is given the sum of their answers. */
async function through(jobs, plan) {
  let queue = [], left = 0, total = 0, release = () => {}, ready = null;
  const open = ({ value }) => { queue = value && [...value]; left = value?.length; total = 0; ready = new Promise((r) => { release = r; }); };
  open(plan.next());
  await crew(import.meta.url, jobs, async () => {
    while (queue && !queue.length) await ready;
    return queue?.pop();
  }, (answer) => {
    total += answer;
    if (--left) return;
    const done = release;
    open(plan.next(total));
    done();
  });
}

/** The first layer and its biases rounded to whole numbers of 1/TOP, as the engine keeps them. */
const rounded = (numbers, last) => numbers.map((v, i) => (i < last ? Math.round(v * TOP) / TOP : v));

/** The net as net.js gives it to the engine, its last layer in the units of the engine's evaluation. */
export function written(numbers, hidden, scale) {
  const { last, size } = partsOf(hidden), first = Int8Array.from(numbers.subarray(0, last), (v) => Math.round(v * TOP));
  const end = Array.from(numbers.subarray(last, size), (v, i) => +(v / (i < 2 * hidden ? TOP * TOP : 1) / scale).toPrecision(6));
  return `globalThis.rafflesiaNet = ${JSON.stringify({ hidden, top: TOP, first: Buffer.from(first.buffer).toString("base64").replace(/=+$/, ""), last: end })};\n`;
}

/** The source of the engine with a net loaded first, after the line of the licence. */
export function joined(net) {
  const engine = readFileSync(new URL("rafflesia.js", ROOT), "utf8"), cut = engine.indexOf("\n") + 1;
  return engine.slice(0, cut) + net + engine.slice(cut);
}

/** Writes rafflesia-net.js beside the file of a net. */
const build = (net) => writeFileSync(join(dirname(net), "rafflesia-net.js"), joined(readFileSync(net, "utf8")));

function load(file) {
  const bytes = statSync(file).size, data = new SharedArrayBuffer(bytes), view = new Uint8Array(data), from = openSync(file, "r");
  for (let at = 0; at < bytes;) at += readSync(from, view, at, Math.min(MAX, bytes - at), at);
  closeSync(from);
  return data;
}

async function train(file, { hidden, passes, jobs, out }) {
  const data = load(file), words = new Int16Array(data), bytes = new Uint8Array(data), total = data.byteLength / SIZE, held = Math.floor(total / HELD), learned = total - held;
  if (!held) throw new Error(`Too few positions to hold one in ${HELD} back: ${total}`);
  const list = new SharedArrayBuffer(total * 4), order = new Uint32Array(list);
  for (let j = 0, a = 0, b = learned; j < total; j++) order[j % HELD === HELD - 1 ? b++ : a++] = j;
  const heldBack = Array.from({ length: held }, (_, n) => order[learned + n] * SIZE);
  const aims = heldBack.map((at) => aimOf(words[at / 2 + 12], 0)), plain = heldBack.map((at) => words[at / 2 + 13]), scale = scaleOf(plain, aims);
  const mean = (sum, n) => (sum / n).toFixed(6), before = errorOf((n) => plain[n], aims, scale).toFixed(6);
  const { biases, last, size } = partsOf(hidden), numbers = new SharedArrayBuffer(size * 4), w = new Float32Array(numbers), shown = new SharedArrayBuffer(size * 4);
  w.forEach((_, i) => { w[i] = i < biases ? (Math.random() - .5) / 10 : i < last ? .5 : (Math.random() - .5) / 10; });
  const grads = new SharedArrayBuffer(jobs * size * 4), g = new Float32Array(grads), moment = new Float32Array(size), spread = new Float32Array(size);
  const steps = passes * Math.ceil(learned / BATCH), common = { data, list, hidden };
  console.log(`${total} positions, ${held} held back, ${size} numbers; on the positions held back, the evaluation without the net has an error of ${before}`);
  const slices = (from, to, n, extra) => Array.from({ length: Math.ceil((to - from) / n) }, (_, k) => ({ ...common, ...extra, from: from + k * n, to: Math.min(to, from + (k + 1) * n), slot: k }));
  await through(jobs, (function* plan() {
    for (let pass = 1, step = 0, best = Infinity; pass <= passes; pass++) {
      const begun = Date.now();
      let error = 0;
      for (let i = learned - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
      for (let from = 0; from < learned; from += BATCH) {
        const to = Math.min(learned, from + BATCH), orders = slices(from, to, Math.ceil((to - from) / jobs), { numbers, grads, batch: to - from });
        error += yield orders;
        const rate = RATE * LOW ** (step++ / steps);
        for (let i = 0; i < size; i++) {
          let slope = 0;
          for (let k = 0; k < orders.length; k++) slope += g[k * size + i];
          moment[i] = .9 * moment[i] + .1 * slope; spread[i] = .999 * spread[i] + .001 * slope * slope;
          w[i] -= rate * moment[i] / (1 - .9 ** step) / (Math.sqrt(spread[i] / (1 - .999 ** step)) + 1e-8);
          if (i < last) w[i] = Math.max(-LIMIT, Math.min(LIMIT, w[i]));
        }
      }
      const exact = yield slices(learned, total, CHECKED, { numbers });
      new Float32Array(shown).set(rounded(w, last));
      const kept = yield slices(learned, total, CHECKED, { numbers: shown });
      const better = kept < best;
      if (better) { best = kept; writeFileSync(out, written(new Float32Array(shown), hidden, scale)); build(out); }
      console.log(`pass ${pass}: error ${mean(error, learned)}, held back ${mean(exact, held)}, rounded ${mean(kept, held)}, ${((Date.now() - begun) / 60000).toFixed(1)} minutes${better ? "" : ", not kept"}`);
    }
  })());
}

async function main() {
  const { values, positionals: [order, ...files] } = parseArgs({
    allowPositionals: true,
    options: {
      jobs: { type: "string", default: "4" }, hidden: { type: "string", default: "128" }, passes: { type: "string", default: "10" },
      out: { type: "string", default: fileURLToPath(new URL("net.js", ROOT)) },
    },
  });
  const needs = { prepare: 2, train: 1, build: 0 }[order];
  if (needs === undefined || files.length !== needs) {
    throw new Error("What to do and its files are needed: node tools/net.js prepare lichess_db_eval.jsonl.zst positions.bin, then train positions.bin, or build");
  }
  checkNumbers(values, ["jobs", "hidden", "passes"]);
  const numbers = Object.fromEntries(["jobs", "hidden", "passes"].map((name) => [name, +values[name]]));
  if (order === "prepare") await prepare(...files, numbers);
  else if (order === "train") await train(...files, { ...numbers, out: values.out });
  else build(values.out);
}

await begin(import.meta.filename, (order) => (order.text === undefined ? slopesOf(order) : positionsOf(order.text)), main);
