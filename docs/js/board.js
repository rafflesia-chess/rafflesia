import { NAMES, SIDES, joined } from "./words.js";

const SVG = "http://www.w3.org/2000/svg", FILES = "abcdefgh";
const SQUARES = [...Array(64).keys()].map((i) => FILES[i % 8] + (8 - Math.floor(i / 8)));
const STEPS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0], Home: [0, -8], End: [0, 8] };

export function pieceImage(type, color) {
  const svg = document.createElementNS(SVG, "svg"), use = document.createElementNS(SVG, "use");
  svg.setAttribute("class", `piece ${color}`);
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `pieces.svg#${type}`);
  svg.append(use);
  return svg;
}

export const make = (tag, props) => Object.assign(document.createElement(tag), props);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const come = (e, from, delay, duration, easing = "cubic-bezier(.2,.8,.2,1)") =>
  e.animate([{ opacity: 0, transform: from }, { transform: "none" }], { duration, delay, easing, fill: "backwards" });
const settle = (box) => box.getAnimations({ subtree: true }).forEach((a) => a.finish());
const margin = (box, names) => box.replaceChildren(...names.map((name) => make("span", { textContent: name })));

function drags(box) {
  let held = null;
  const ours = (e) => held?.id === e.pointerId;
  const under = (e) => { const sq = document.elementFromPoint(e.clientX, e.clientY)?.closest(".sq"); return box.contains(sq) ? sq : null; };
  const aim = (to) => box.querySelectorAll(".aim, .to").forEach((sq) => sq.classList.toggle("aim", sq === to));
  const noClick = () => {
    const stop = (e) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } };
    box.addEventListener("click", stop, true);
    setTimeout(() => box.removeEventListener("click", stop, true), 50);
  };
  const end = (e) => {
    if (!ours(e)) return;
    const { sq, piece, on } = held, to = e.type === "pointerup" && on ? under(e) : null;
    held = null;
    if (!on) return;
    aim(); noClick();
    sq.classList.remove("lifted"); piece.style.removeProperty("translate");
    if (to?.classList.contains("to")) to.click();
  };
  box.addEventListener("pointerdown", (e) => {
    const sq = e.target.closest(".sq.mine");
    if (sq && !held && e.button === 0) held = { sq, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
  });
  box.addEventListener("pointermove", (e) => {
    if (!ours(e)) return;
    const { sq } = held;
    if (!held.on) {
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return;
      if (!sq.classList.contains("from")) sq.click();
      if (!sq.classList.contains("from") || !sq.firstChild) { held = null; return; }
      held.on = true; held.piece = sq.firstChild; sq.classList.add("lifted");
      box.setPointerCapture(e.pointerId);
    }
    const r = sq.getBoundingClientRect();
    held.piece.style.setProperty("translate", `${e.clientX - r.left - r.width / 2}px ${e.clientY - r.top - r.height / 2}px`);
    const to = under(e);
    aim(to?.classList.contains("to") ? to : null);
  });
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
}

export function openBoard(box, ranks, files, press) {
  const squares = new Map(SQUARES.map((at, i) => {
    const sq = make("button", { type: "button", className: (i + Math.floor(i / 8)) % 2 ? "sq dark" : "sq light", tabIndex: at === "e2" ? 0 : -1 });
    sq.dataset.at = at;
    sq.addEventListener("click", () => press(at));
    return [at, sq];
  }));
  let order = null, flipped = null;
  const goTo = (at) => {
    for (const [name, sq] of squares) sq.tabIndex = name === at ? 0 : -1;
    squares.get(at).focus();
  };
  box.addEventListener("keydown", (e) => {
    const step = STEPS[e.key], i = order.indexOf(e.target.dataset.at);
    if (!step || i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const row = Math.min(7, Math.max(0, Math.floor(i / 8) + step[0])), col = Math.min(7, Math.max(0, (i % 8) + step[1]));
    goTo(order[row * 8 + col]);
  });
  drags(box);
  for (const type of ["pointerdown", "keydown"]) box.addEventListener(type, () => settle(box), true);
  return {
    goTo,
    form(rows, after = 0) {
      if (still()) return { done: 0, moves: [] };
      settle(box);
      const moves = order.flatMap((at, i) => {
        const up = 7 - Math.floor(i / 8), col = i % 8, sq = squares.get(at);
        return [come(sq, "scale(.6)", after + (up + col) * 32, 420), sq.firstChild && come(sq.firstChild, "translateY(-40%) scale(1.15)", after + 520 + up * 55 + col * 12, 460, "cubic-bezier(.3,1.3,.5,1)")];
      }).filter(Boolean);
      moves.push(come(ranks, "none", after + 600, 500), come(files, "none", after + 600, 500));
      rows.forEach((row, i) => moves.push(come(row, `translateY(${i ? 12 : -12}px)`, after + 300, 500)));
      return { done: after + 1450, moves };
    },
    draw(c, { flip, last, from, targets, mine }) {
      if (flip !== flipped) {
        const turned = flip ? [...SQUARES].reverse() : SQUARES;
        box.replaceChildren(...turned.map((at) => squares.get(at)));
        margin(ranks, turned.filter((_, i) => i % 8 === 0).map((at) => at[1]));
        margin(files, turned.slice(56).map((at) => at[0]));
        order = turned; flipped = flip;
      }
      const checked = c.inCheck() ? c.findPiece({ type: "k", color: c.turn() })[0] : "";
      for (const [at, sq] of squares) {
        const piece = c.get(at), shown = piece ? piece.color + piece.type : "";
        if (sq.dataset.piece !== shown) {
          sq.dataset.piece = shown;
          sq.replaceChildren(...(piece ? [pieceImage(piece.type, piece.color)] : []));
        }
        const is = { last: last.includes(at), from: from === at, to: targets.includes(at), check: at === checked, mine: !!piece && piece.color === mine };
        for (const [name, on] of Object.entries(is)) sq.classList.toggle(name, on);
        sq.setAttribute("aria-label", joined(", ", [at, piece ? `${SIDES[piece.color]} ${NAMES[piece.type]}` : "empty", is.from && "picked up", is.to && "can move here", is.check && "in check"]));
      }
    },
  };
}
