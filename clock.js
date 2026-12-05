/** The time to think for a move with a clock, as think() of rafflesia.js takes it: ms at most, and aim in a usual position.
 *  left: the time left and more: the increment, both in milliseconds. togo: the moves until the next time control, if any.
 *  A move takes about a 22nd of the time left and the increment, up to three times as much when the best move is not clear,
 *  and never more than a third of the time left. */
export function timeOf(left, more = 0, togo = 0) {
  const share = left / (togo || 22) + more, atMost = (time) => Math.max(1, Math.min(time, left / 3) - 30);
  return { ms: atMost(3 * share), aim: atMost(share) };
}
