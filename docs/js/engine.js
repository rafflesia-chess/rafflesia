export const LEVELS = [
  { name: "Beginner", elo: 600, depth: 1, heat: 100 },
  { name: "Easy", elo: 950, depth: 1, heat: 65 },
  { name: "Medium", elo: 1250, depth: 2, heat: 45 },
  { name: "Hard", elo: 1600, depth: 3, heat: 20 },
  { name: "Very hard", elo: 2200, depth: 5 },
  { name: "Full strength", elo: 2890, ms: 1500 },
];
const OPENING = { plies: 8, depth: 5, heat: 15, among: 4 }, WIN = 2000;

export const share = (ev) => (ev.mate ? (ev.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * ev.cp)));

export const positionOf = (c, plies = Infinity) => ({ fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", moves: c.history({ verbose: true }).slice(0, plies).map((m) => m.lan) });

const worthOf = (ev) => (ev.mate ? Math.sign(ev.mate) * (WIN - Math.abs(ev.mate)) : Math.max(-WIN / 2, Math.min(WIN / 2, ev.cp)));

async function draw(ask, c, { depth, heat, among = Infinity }) {
  const { fen, moves } = positionOf(c), side = c.turn() === "w" ? 1 : -1, rated = [];
  for (const { lan, san } of c.moves({ verbose: true })) {
    const ev = await ask({ fen, moves: [...moves, lan], depth });
    rated.push({ lan, worth: ev ? side * worthOf(ev) : san.endsWith("#") ? WIN : 0 });
  }
  const best = rated.sort((a, b) => b.worth - a.worth).slice(0, among), weights = best.map((r) => Math.exp((r.worth - best[0].worth) / heat));
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  return (best.find((_, i) => (left -= weights[i]) < 0) || best[0]).lan;
}

export async function choose(ask, c, level, time) {
  const rating = level.heat ? level : c.history().length < OPENING.plies ? OPENING : null;
  if (rating) return draw(ask, c, rating);
  return (await ask({ ...positionOf(c), depth: level.depth, ms: level.ms, ...time })).line[0];
}

export function openEngine(file) {
  let worker = null;
  const waiting = [];
  const stop = () => { worker?.terminate(); worker = null; waiting.splice(0).forEach(({ fail }) => fail(new Error("stopped"))); };
  const ask = (settings) => new Promise((done, fail) => {
    if (!worker) {
      worker = new Worker(file);
      worker.onmessage = ({ data }) => waiting.shift().done(data);
      worker.onerror = stop;
    }
    waiting.push({ done, fail });
    worker.postMessage(settings);
  });
  return { ask, stop };
}
