export const NAMES = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
export const SIDES = { w: "White", b: "Black" };
export const joined = (glue, parts) => parts.filter(Boolean).map((part) => (glue === ". " ? part.replace(/\.$/, "") : part)).join(glue);
export const other = (side) => (side === "w" ? "b" : "w");

export const moveSaid = (m) => joined(", ", [
  m.san.startsWith("O-O-O") ? `${SIDES[m.color]} castles queenside` : m.san.startsWith("O-O") ? `${SIDES[m.color]} castles kingside` : `${SIDES[m.color]} ${NAMES[m.piece]} from ${m.from} to ${m.to}`,
  m.captured && `takes ${NAMES[m.captured]}`,
  m.promotion && `becomes ${NAMES[m.promotion]}`,
  m.san.endsWith("#") ? "checkmate" : m.san.endsWith("+") && "check",
]);

const numberOf = (ply) => `${Math.ceil(ply / 2)}.${ply % 2 ? "" : ".."}`;

export const lineOf = (moves, from) => moves.map((m, i) => (i === 0 || m.color === "w" ? numberOf(from + i + 1) + " " : "") + m.san).join(" ");

const canMate = (c, color) => {
  const own = c.board().flat().filter((p) => p?.color === color && p.type !== "k");
  return own.length > 1 || own.some((p) => !"nb".includes(p.type));
};

export function resultOf({ c, you, resigned, flag }) {
  if (resigned) return "You resigned. Rafflesia wins.";
  if (flag) return !canMate(c, other(flag)) ? "Time is up, but the other side cannot mate: a draw." : flag === you ? "Your time is up. Rafflesia wins." : "Rafflesia's time is up. You win.";
  if (c.isCheckmate()) return c.turn() === you ? "Checkmate. Rafflesia wins." : "Checkmate. You win.";
  if (c.isStalemate()) return "Stalemate: a draw.";
  if (c.isThreefoldRepetition()) return "Threefold repetition: a draw.";
  if (c.isInsufficientMaterial()) return "Neither side can mate: a draw.";
  return c.isDraw() ? "Fifty-move rule: a draw." : "";
}

export const evalText = (ev) => (ev.mate ? `${SIDES[ev.mate > 0 ? "w" : "b"]} mates in ${Math.abs(ev.mate)}` : `Evaluation ${ev.cp > 0 ? "+" : ev.cp < 0 ? "−" : ""}${Math.abs(ev.cp / 100).toFixed(1)}`);

export const clockText = (ms) => {
  const t = Math.max(0, ms);
  return t < 10000 ? (Math.floor(t / 100) / 10).toFixed(1) : `${Math.floor(t / 60000)}:${String(Math.floor(t / 1000) % 60).padStart(2, "0")}`;
};
