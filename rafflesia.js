/*! rafflesia, a chess engine: https://github.com/mcanzi/rafflesia, MIT licence, Copyright (c) 2026 Massimiliano Canzi */
(() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
  const VAL = [0, 100, 320, 330, 500, 900, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
  const MATE = 30000, INF = 32000, NEAR_MATE = MATE - 200, TOP = NEAR_MATE - 1000;
  // Started from the piece values and tables of PeSTO (Ronald Friederich), https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function
  const WEIGHTS = {
    worth: [[0, 102, 346, 375, 502, 1038, 0], [0, 137, 265, 284, 501, 949, 0]],
    mobile: [[0, 0, 3.3, 5.3, 3.6, 1.7], [0, 0, 2.2, 4.1, 0.1, -1]],
    passed: [[0, 2, -0.6, 1, 8, 19.8, 56.2], [0, 10, 13.7, 27.3, 54.1, 82, 86.9]],
    single: [[-13.9], [-9.3]],
    double: [[-3.6], [-11.3]],
    exposed: [[-17.1], [1]],
    file: [[10, 36.3], [10.7, -6.7]],
    pair: [[30.1], [43.4]],
    threat: [[13.1], [-3.1]],
    tempo: [[11.8], [5.2]],
    place: [[null,
      [0, 0, 0, 0, 0, 0, 0, 0, 102, 123, 64, 66, 39, 86, 6, -15,
       -4, -1, 13, 27, 45, 37, 20, -26, -28, -8, -12, 10, 3, -5, 0, -35,
       -44, -26, -19, -6, 0, -15, -15, -41, -35, -21, -18, -28, -17, -17, 13, -27,
       -49, -20, -39, -41, -35, 1, 15, -41, 0, 0, 0, 0, 0, 0, 0, 0],
      [-162, -94, -47, -53, 50, -100, -21, -124, -56, -41, 61, 37, 2, 72, -8, -12,
       -40, 68, 33, 71, 96, 121, 66, 22, -7, 22, 25, 51, 33, 76, 23, 27,
       -9, -6, 25, 14, 37, 27, 22, -3, -20, -9, 15, 21, 26, 22, 31, -13,
       -16, -53, -8, 7, 13, 24, -9, -36, -112, -18, -58, -23, -9, -29, -16, -3],
      [-29, -1, -81, -43, -39, -59, -21, 8, -39, 3, -26, -19, 19, 13, 3, -48,
       -25, 22, 24, 30, 37, 50, 23, -7, 6, -3, 12, 45, 32, 36, -5, 0,
       -1, 15, 4, 25, 26, 3, 6, 5, -2, 3, 12, 7, 7, 21, 6, 6,
       16, 13, 16, -1, 8, 9, 30, 2, -34, -9, -14, -26, -17, -12, -55, -15],
      [27, 43, 50, 107, 79, 38, 50, 11, 15, -1, 51, 69, 75, 67, 20, 25,
       -8, 19, 11, 26, 19, 35, 63, 4, -37, -27, -15, 18, -4, 16, -26, -34,
       -43, -44, -10, -17, -7, -12, -20, -35, -61, -46, -24, -19, -14, -13, -26, -46,
       -42, -34, -34, -13, -6, -5, -23, -82, -20, -21, -5, 8, 9, 0, -46, -29],
      [-29, -6, 31, -3, 44, 34, 20, 33, -3, -41, -2, -9, -27, 32, 8, 47,
       -13, -13, -5, 3, 2, 52, 32, 39, -29, -22, -20, -14, -20, -4, -20, -1,
       -5, -26, -8, -9, -2, 2, -1, 2, -11, 6, -8, -1, -4, 8, 16, 17,
       -15, -6, 15, 11, 16, 23, -1, 0, 9, -15, -2, 16, -7, -34, -33, -43],
      [-58, 24, 25, -11, -52, -29, 2, 18, 28, -5, -9, -9, 2, 19, -33, -34,
       -7, 15, -22, -20, -23, 19, 28, -38, -18, -48, -19, -41, -36, -28, -31, -45,
       -41, -7, -32, -22, -29, -53, -34, -51, -18, -23, -7, -47, -33, -21, -12, -30,
       1, 12, -9, -62, -44, -19, 8, 8, -21, 32, 20, -63, 0, -30, 24, 6]], [null,
      [0, 0, 0, 0, 0, 0, 0, 0, 127, 125, 103, 83, 91, 94, 112, 122,
       42, 39, 24, 9, -10, -3, 23, 32, -10, -15, -34, -40, -41, -40, -23, -21,
       -20, -24, -41, -43, -46, -43, -32, -37, -32, -30, -46, -37, -37, -37, -37, -44,
       -21, -23, -25, -26, -28, -32, -33, -37, 0, 0, 0, 0, 0, 0, 0, 0],
      [-29, -15, 3, -8, -1, -3, -44, -55, 4, 7, -5, 19, 14, -2, -8, -21,
       2, -6, 29, 27, 11, 6, 5, -23, -2, 19, 38, 31, 33, 16, 23, 1,
       -11, 12, 26, 38, 29, 28, 11, -5, -20, 16, 10, 26, 21, 8, -9, -7,
       -38, -1, 12, 5, 0, -5, -10, -32, -21, -50, -12, -4, -2, -25, -41, -43],
      [0, -15, 8, -3, 14, -8, 4, 2, -7, 9, 10, 14, 5, 13, -8, -17,
       11, 0, 13, 14, -2, 2, 0, -3, -5, 19, 14, 8, 16, 10, 7, 1,
       -1, 2, 28, 15, 4, 8, 8, -27, -13, 14, 12, 12, 14, 8, 2, -8,
       -3, -20, -2, -2, -1, -5, -18, -26, -7, -8, -36, 4, -20, -17, -5, -31],
      [6, 5, 3, -11, -7, -6, -2, 10, 19, 27, 12, 4, -2, -4, 15, 10,
       12, 10, 15, 4, 1, -2, -4, 6, 11, 9, 23, 3, 13, 0, 8, 11,
       -1, 10, 10, 3, -5, -3, 1, -6, -6, -6, -14, -6, -7, -8, -1, -6,
       -5, -12, -4, -15, -18, -11, -10, -2, -9, -2, -4, -7, -12, -18, 5, -28],
      [-13, 6, 11, 31, 15, 20, 8, 6, -26, 32, 37, 50, 68, 33, 27, 2,
       -27, -2, 14, 47, 47, 27, 10, 1, 5, 27, 37, 54, 59, 41, 42, 24,
       -20, 22, 24, 40, 22, 11, 27, 2, -19, -39, 5, 4, -3, -8, -12, -40,
       -44, -44, -41, -42, -42, -48, -56, -56, -65, -54, -63, -60, -27, -38, -30, -47],
      [-57, -8, 1, -10, 7, 32, 24, -10, 13, 29, 28, 25, 28, 15, 35, 15,
       34, 34, 47, 34, 32, 6, -13, 11, 0, 43, 43, 37, 35, 34, 34, 3,
       -12, 10, 28, 28, 28, 31, 19, -12, -25, 9, 12, 22, 24, 17, 12, -10,
       -26, -9, 3, 16, 15, 9, -5, -17, -49, -33, -26, -11, -29, -19, -26, -41]]],
  };
  const KN = [-33, -31, -18, -14, 14, 18, 31, 33];
  const KG = [-17, -16, -15, -1, 1, 15, 16, 17], SLIDER = [B, R, B, R, R, B, R, B];
  const WAYS = [null, null, KN, [-17, -15, 15, 17], [-16, -1, 1, 16], KG, KG];
  const CASTLES = [[[0x74, 0x76, 0x77, 0x75, 1], [0x74, 0x72, 0x70, 0x73, 2]], [[0x04, 0x06, 0x07, 0x05, 4], [0x04, 0x02, 0x00, 0x03, 8]]];

  let seed = 0x9e3779b9;
  // Random numbers: mulberry32 (Tommy Ettinger), https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
  const rnd = () => {
    seed = seed + 0x6d2b79f5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, seed | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return x ^ x >>> 14;
  };
  const keys = (n) => {
    const halves = [new Int32Array(n), new Int32Array(n)];
    for (let i = 0; i < n; i++) for (const half of halves) half[i] = rnd();
    return halves;
  };
  const ZP = keys(16 * 128), ZC = keys(16), ZE = keys(128), [[ZS0], [ZS1]] = keys(1);

  const CMASK = new Int32Array(128).fill(15);
  CMASK[0x74] = 15 & ~3; CMASK[0x77] = 15 & ~1; CMASK[0x70] = 15 & ~2;
  CMASK[0x04] = 15 & ~12; CMASK[0x07] = 15 & ~4; CMASK[0x00] = 15 & ~8;

  const PSQ = [0, 1].map((end) => Int16Array.from({ length: 16 * 128 }, (_, i) => {
    const p = i >> 7, s = i & 127, t = p & 7;
    if (!t || t > K || s & 0x88) return 0;
    const v = WEIGHTS.worth[end][t] + WEIGHTS.place[end][t][((p & BLACK ? 7 - (s >> 4) : s >> 4) << 3) + (s & 7)];
    return p & BLACK ? -v : v;
  }));

  const SQUARES = Array.from({ length: 64 }, (_, i) => (i >> 3 << 4) + (i & 7));
  const board = new Int8Array(128);
  let side = 0, castle = 0, ep = -1, h0 = 0, h1 = 0, mg = 0, eg = 0, phase = 0;
  const kingSq = [0, 0];
  const PLIES = 1 << 14, KEPT = 10, past = new Int32Array(PLIES * KEPT);
  let top = 0, clock = 0;

  const sqName = (s) => "abcdefgh"[s & 7] + (8 - (s >> 4));
  const parseSq = (n) => (8 - +n[1]) * 16 + (n.charCodeAt(0) - 97);

  function count(s, p, by) {
    const i = p * 128 + s;
    h0 ^= ZP[0][i]; h1 ^= ZP[1][i]; mg += by * PSQ[0][i]; eg += by * PSQ[1][i]; phase += by * PHASE[p & 7];
  }
  function rights() {
    h0 ^= ZC[0][castle]; h1 ^= ZC[1][castle];
    if (ep >= 0) { h0 ^= ZE[0][ep]; h1 ^= ZE[1][ep]; }
  }
  const turn = () => { side ^= 1; h0 ^= ZS0; h1 ^= ZS1; };
  const put = (s, p) => { board[s] = p; count(s, p, 1); };
  const take = (s) => { const p = board[s]; board[s] = 0; count(s, p, -1); return p; };

  function valid(fen) {
    const [pos = "", stm, cas = "-", eps = "-"] = String(fen).trim().split(/\s+/), rows = pos.split("/");
    const width = (row) => [...row].reduce((n, ch) => n + (+ch || 1), 0), kings = (k) => pos.split(k).length === 2;
    return rows.length === 8 && rows.every((r) => /^[1-8pnbrqkPNBRQK]+$/.test(r) && width(r) === 8) && kings("K") && kings("k")
      && !/p/i.test(rows[0] + rows[7]) && /^[wb]$/.test(stm) && /^(-|[KQkq]{1,4})$/.test(cas) && /^(-|[a-h][36])$/.test(eps);
  }

  function setFen(fen) {
    if (!valid(fen)) throw new Error(`Not a chess position: ${fen}`);
    board.fill(0); top = h0 = h1 = mg = eg = phase = 0;
    const [pos, stm, cas = "-", eps = "-", half = 0] = fen.trim().split(/\s+/);
    let row = 0, col = 0;
    for (const ch of pos) {
      if (ch === "/") { row++; col = 0; continue; }
      if (ch >= "1" && ch <= "8") { col += +ch; continue; }
      const t = "pnbrqk".indexOf(ch.toLowerCase()) + 1;
      const c = ch === ch.toLowerCase() ? BLACK : 0;
      const s = row * 16 + col;
      put(s, t | c);
      if (t === K) kingSq[c >> 3] = s;
      col++;
    }
    side = 0;
    if (stm === "b") turn();
    castle = (cas.includes("K") ? 1 : 0) | (cas.includes("Q") ? 2 : 0) | (cas.includes("k") ? 4 : 0) | (cas.includes("q") ? 8 : 0);
    clock = Math.min(100, Math.max(0, +half || 0));
    ep = eps === "-" ? -1 : parseSq(eps);
    if (ep >= 0 && (board[ep] || board[ep + (side ? -16 : 16)] !== (P | (side ? 0 : BLACK)))) ep = -1;
    rights();
    if (inCheck(side ^ 1)) throw new Error(`The side that has just moved is in check: ${fen}`);
  }

  /** The square of the least valuable piece of a side that attacks s, or -1. */
  function attacker(s, by) {
    const c = by ? BLACK : 0, pd = by ? -16 : 16;
    for (const d of [pd - 1, pd + 1]) { const f = s + d; if (!(f & 0x88) && board[f] === (P | c)) return f; }
    for (const d of KN) { const f = s + d; if (!(f & 0x88) && board[f] === (N | c)) return f; }
    let least = -1, worth = 9;
    for (let i = 0; i < 8; i++) {
      const d = KG[i];
      let f = s + d;
      while (!(f & 0x88) && !board[f]) f += d;
      if (f & 0x88) continue;
      const p = board[f], t = p & 7;
      if ((p & BLACK) === c && t < worth && (t === Q || t === SLIDER[i] || (t === K && f === s + d))) { least = f; worth = t; }
    }
    return least;
  }
  const attacked = (s, by) => attacker(s, by) >= 0;
  const inCheck = (sd) => attacked(kingSq[sd], sd ^ 1);

  const mv = (f, t, pr, fl) => f | (t << 7) | (pr << 14) | (fl << 17);
  const mFrom = (m) => m & 127, mTo = (m) => (m >> 7) & 127, mPro = (m) => (m >> 14) & 7, mFlag = (m) => m >> 17;

  function gen(out, capturesOnly) {
    const c = side ? BLACK : 0, opp = side ? 0 : BLACK;
    const fwd = side ? 16 : -16, startRow = side ? 1 : 6, promoRow = side ? 7 : 0;
    const pawn = (s, f) => {
      if ((f >> 4) !== promoRow) { out.push(mv(s, f, 0, 0)); return; }
      out.push(mv(s, f, Q, 0));
      if (!capturesOnly) out.push(mv(s, f, N, 0), mv(s, f, R, 0), mv(s, f, B, 0));
    };
    for (const s of SQUARES) {
      const p = board[s];
      if (!p || (p & BLACK) !== c) continue;
      const t = p & 7;
      if (t === P) {
        const f = s + fwd;
        if (!(f & 0x88) && !board[f]) {
          if (!capturesOnly || (f >> 4) === promoRow) pawn(s, f);
          if (!capturesOnly && (s >> 4) === startRow && !board[f + fwd]) out.push(mv(s, f + fwd, 0, 4));
        }
        for (const d of [fwd - 1, fwd + 1]) {
          const x = s + d;
          if (x & 0x88) continue;
          if (board[x] && (board[x] & BLACK) === opp) pawn(s, x);
          else if (x === ep) out.push(mv(s, x, 0, 1));
        }
        continue;
      }
      for (const d of WAYS[t]) {
        for (let f = s + d; !(f & 0x88); f += d) {
          const q = board[f];
          if (q ? (q & BLACK) === opp : !capturesOnly) out.push(mv(s, f, 0, 0));
          if (q || t === N || t === K) break;
        }
      }
      if (t !== K || capturesOnly) continue;
      for (const [from, to, rook, over, right] of CASTLES[side]) {
        if ((castle & right) && s === from && board[rook] === (R | c) && !board[over] && !board[to] && (right & 5 || !board[rook + 1])
          && ![from, over, to].some((x) => attacked(x, side ^ 1))) out.push(mv(s, to, 0, 2));
      }
    }
    return out;
  }

  function save(cap, m) {
    const i = top++ * KEPT;
    past[i] = cap; past[i + 1] = castle; past[i + 2] = ep; past[i + 3] = h0; past[i + 4] = h1; past[i + 5] = m;
    past[i + 6] = mg; past[i + 7] = eg; past[i + 8] = phase; past[i + 9] = clock;
  }
  function restore() {
    const i = --top * KEPT;
    side ^= 1;
    castle = past[i + 1]; ep = past[i + 2]; h0 = past[i + 3]; h1 = past[i + 4];
    mg = past[i + 6]; eg = past[i + 7]; phase = past[i + 8]; clock = past[i + 9];
    return i;
  }

  const castled = (to) => CASTLES[side].find((c) => c[1] === to);

  function make(m) {
    const f = mFrom(m), t = mTo(m), pr = mPro(m), fl = mFlag(m);
    const p = board[f], c = p & BLACK;
    save(board[t], m);
    clock = board[t] || (p & 7) === P ? 0 : clock + 1;
    rights();
    if (board[t]) take(t);
    take(f);
    put(t, pr ? pr | c : p);
    if (fl & 1) take(t + (side ? -16 : 16));
    if (fl & 2) { const [, , rook, over] = castled(t); put(over, take(rook)); }
    if ((p & 7) === K) kingSq[side] = t;
    castle &= CMASK[f] & CMASK[t];
    ep = fl & 4 ? (f + t) >> 1 : -1;
    rights();
    turn();
    if (inCheck(side ^ 1)) { unmake(); return false; }
    return true;
  }

  function unmake() {
    const i = restore(), cap = past[i], m = past[i + 5];
    const f = mFrom(m), t = mTo(m), pr = mPro(m), fl = mFlag(m);
    let p = board[t];
    if (pr) p = P | (p & BLACK);
    board[f] = p; board[t] = cap;
    if (fl & 1) board[t + (side ? -16 : 16)] = P | (side ? 0 : BLACK);
    if (fl & 2) { const [, , rook, over] = castled(t); board[rook] = board[over]; board[over] = 0; }
    if ((p & 7) === K) kingSq[side] = f;
  }

  function perft(d) {
    if (d === 0) return 1;
    let n = 0;
    for (const m of gen([], false)) if (make(m)) { n += perft(d - 1); unmake(); }
    return n;
  }

  const { mobile, passed, single, double, exposed, file, pair, threat, tempo } = WEIGHTS;
  const pawns = [new Int8Array(10), new Int8Array(10)], front = [new Int8Array(10), new Int8Array(10)];
  const NEAR = new Uint8Array(1 << 14);
  for (const s of SQUARES) for (const k of SQUARES) NEAR[k << 7 | s] = +(Math.abs((s >> 4) - (k >> 4)) < 3 && Math.abs((s & 7) - (k & 7)) < 3);

  const rankOf = (s, w) => (w ? s >> 4 : 7 - (s >> 4));

  function judge() {
    let m = mg, e = eg;
    const bishops = [0, 0], near = [0, 0];
    const add = (w, weight, i, times) => { const n = w ? -times : times; m += n * weight[0][i]; e += n * weight[1][i]; };
    for (const w of [0, 1]) { pawns[w].fill(0); front[w].fill(8); }
    for (const s of SQUARES) {
      const p = board[s];
      if ((p & 7) !== P) continue;
      const w = p >> 3, f = (s & 7) + 1, rank = rankOf(s, w);
      pawns[w][f]++;
      if (rank < front[w][f]) front[w][f] = rank;
    }
    for (const s of SQUARES) {
      const p = board[s];
      if (!p) continue;
      const t = p & 7, w = p >> 3, o = w ^ 1, f = (s & 7) + 1;
      if (t === P) {
        const rank = rankOf(s, w), ahead = 7 - rank;
        if (front[o][f] >= ahead && front[o][f - 1] >= ahead && front[o][f + 1] >= ahead) add(w, passed, rank, 1);
        if (!pawns[w][f - 1] && !pawns[w][f + 1]) add(w, single, 0, 1);
        if (pawns[w][f] > 1) add(w, double, 0, 1);
        continue;
      }
      if (t === K) {
        for (let g = f - 1; g <= f + 1; g++) if (g > 0 && g < 9 && !pawns[w][g]) add(w, exposed, 0, 1);
        continue;
      }
      if (t === B && ++bishops[w] === 2) add(w, pair, 0, 1);
      if (t === R && !pawns[w][f]) add(w, file, pawns[o][f] ? 0 : 1, 1);
      const king = kingSq[o] << 7;
      let free = 0, close = 0;
      for (const d of WAYS[t]) {
        for (let x = s + d; !(x & 0x88); x += d) {
          close += NEAR[king | x];
          if (board[x]) { if (board[x] >> 3 !== w) free++; break; }
          free++;
          if (t === N) break;
        }
      }
      add(w, mobile, t, free);
      near[w] += close * (t === Q ? 3 : 2);
    }
    add(0, threat, 0, (near[0] * near[0] - near[1] * near[1]) / 100);
    add(side, tempo, 0, 1);
    const middle = Math.min(24, phase), score = (m * middle + e * (24 - middle)) / 24 | 0;
    return Math.max(-TOP, Math.min(TOP, side ? -score : score));
  }

  const seen0 = new Int32Array(1 << 16), seen1 = new Int32Array(1 << 16), seenScore = new Int16Array(1 << 16);
  function evaluate() {
    const i = h0 & 0xffff;
    if (seen0[i] !== h0 || seen1[i] !== h1) { seenScore[i] = judge(); seen0[i] = h0; seen1[i] = h1; }
    return seenScore[i];
  }

  const TT_SIZE = 1 << 20, TT_MASK = TT_SIZE - 1;
  const ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int16Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
  const worked = new Int32Array(16 * 128), stands = new Int32Array(256), killers = [];
  let nodes = 0, stopAt = 0, stopped = false, choice = 0, effort = 0;

  const swaps = new Int32Array(40), taken = new Int32Array(40);
  /** Whether a capture loses material once every exchange on its square is played. */
  function losing(m) {
    const t = mTo(m), won = VAL[board[t] & 7];
    let x = mFrom(m), on = VAL[board[x] & 7] || MATE, by = side, n = 0;
    if (on <= won || mPro(m) || mFlag(m)) return false;
    swaps[0] = won;
    do {
      taken[n++] = x << 4 | board[x];
      board[x] = 0; by ^= 1;
      x = attacker(t, by);
      if (x >= 0) { swaps[n] = on - swaps[n - 1]; on = VAL[board[x] & 7] || MATE; }
    } while (x >= 0);
    for (let i = n; i--;) board[taken[i] >> 4] = taken[i] & 15;
    while (--n) swaps[n - 1] = Math.min(swaps[n - 1], -swaps[n]);
    return swaps[0] < 0;
  }

  const victimScore = (m) => {
    const t = mTo(m), cap = mFlag(m) & 1 ? P : board[t] & 7;
    return cap ? 10 * VAL[cap] - VAL[board[mFrom(m)] & 7] / 10 + 1000 : 0;
  };

  const late = () => { if ((++nodes & 2047) === 0 && !(Date.now() <= stopAt)) stopped = true; return stopped; };
  function repeated() {
    for (let i = top - 2, last = Math.max(0, top - clock); i >= last; i -= 2) if (past[i * KEPT + 3] === h0 && past[i * KEPT + 4] === h1) return true;
    return false;
  }
  const tried = (m) => board[mFrom(m)] * 128 + mTo(m);

  function* ordered(moves, ply, ttm) {
    const sc = moves.map((m) => {
      if (m === ttm) return 1e9;
      const won = victimScore(m);
      if (won) return (losing(m) ? -1e7 : 1e7) + won;
      return mPro(m) === Q ? 1e7 : killers[ply]?.includes(m) ? 9e6 : worked[tried(m)];
    });
    for (let i = 0; i < moves.length; i++) {
      let b = i;
      for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[b]) b = j;
      const m = moves[b];
      if (sc[b] < -5e6 && ply < 0) return;
      moves[b] = moves[i]; sc[b] = sc[i];
      yield m;
    }
  }

  const EXACT = 1, LEAST = 2, MOST = 3;
  const keptMove = (slot) => (ttKey[slot] === h1 ? ttMove[slot] : 0);
  /** The score kept for this position, or null when it is not deep enough or does not settle the window. */
  function known(slot, depth, alpha, beta, ply) {
    if (beta - alpha > 1 || ttKey[slot] !== h1 || ttDepth[slot] < depth) return null;
    const raw = ttScore[slot], s = raw > NEAR_MATE ? raw - ply : raw < -NEAR_MATE ? raw + ply : raw, f = ttFlag[slot];
    return f === EXACT || (f === LEAST ? s >= beta : s <= alpha) ? s : null;
  }
  function keep(slot, depth, m, s, ply, flag) {
    ttKey[slot] = h1; ttMove[slot] = m; ttDepth[slot] = depth; ttFlag[slot] = flag;
    ttScore[slot] = s > NEAR_MATE ? s + ply : s < -NEAR_MATE ? s - ply : s;
  }

  function quiesce(alpha, beta, ply) {
    if (late()) return 0;
    const slot = h0 & TT_MASK, found = known(slot, 0, alpha, beta, ply);
    if (found !== null) return found;
    const stand = evaluate(), from = alpha;
    let best = stand, bestMove = 0;
    if (stand >= beta || ply > 60) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of ordered(gen([], true), -1, keptMove(slot))) {
      if (!mPro(m) && stand + VAL[board[mTo(m)] & 7 || P] + 200 < alpha) continue;
      if (!make(m)) continue;
      const s = -quiesce(-beta, -alpha, ply + 1);
      unmake();
      if (stopped) return 0;
      if (s > best) { best = s; bestMove = m; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) break;
    }
    if (ttKey[slot] !== h1 || ttDepth[slot] <= 0) keep(slot, 0, bestMove, best, ply, best >= beta ? LEAST : best > from ? EXACT : MOST);
    return best;
  }

  /** Whether neither side has enough left to mate: at most one knight or bishop on the board. */
  function bare() {
    if (phase > 1) return false;
    for (const s of SQUARES) { const t = board[s] & 7; if (t === P || t > B && t < K) return false; }
    return true;
  }

  function pass() {
    save(0, 0);
    rights(); ep = -1; rights();
    clock = 0;
    turn();
  }

  function search(depth, alpha, beta, ply, mayPass) {
    const check = inCheck(side);
    if (ply && (repeated() || (clock > 99 && !check) || bare())) return 0;
    if (check && ply < 40) depth++;
    if (depth <= 0) return quiesce(alpha, beta, ply);
    if (late()) return 0;

    const slot = h0 & TT_MASK, ttm = keptMove(slot), narrow = beta - alpha === 1, found = ply ? known(slot, depth, alpha, beta, ply) : null;
    if (found !== null) return found;
    const stand = check ? -INF : evaluate(), better = !check && ply > 1 && stand > stands[ply - 2];
    stands[ply] = stand;
    if (!check && narrow && Math.abs(beta) < NEAR_MATE) {
      if (depth <= 6 && stand - 85 * (depth - +better) >= beta) return stand;
      if (mayPass && depth >= 3 && stand >= beta && phase > 4) {
        pass();
        const s = -search(depth - 3 - (depth >> 2), -beta, 1 - beta, ply + 1, false);
        restore();
        if (stopped) return 0;
        if (s >= beta) return s > NEAR_MATE ? beta : s;
      }
    }

    const from = alpha, quiets = [];
    let best = -INF, bestMove = 0, legal = 0;
    for (const m of ordered(gen([], false), ply, ttm)) {
      const before = nodes, quiet = !victimScore(m) && !mPro(m), index = tried(m);
      if (quiet && !check && narrow && best > -NEAR_MATE && ((depth <= 5 && quiets.length > (better ? 3 + depth * depth : 1 + (depth * depth >> 1)))
        || (depth <= 3 && stand + 60 + 110 * depth <= alpha))) continue;
      if (!make(m)) continue;
      legal++;
      let s = 0;
      const less = quiet && !check && depth >= 3 && legal > 3 && !inCheck(side)
        ? Math.max(0, Math.min(depth - 2, Math.round(Math.log(depth) * Math.log(legal) / 2.1) + (narrow ? 1 : 0) - (worked[index] > 2000 ? 1 : 0))) : 0;
      if (legal > 1) s = -search(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
      if (legal > 1 && less && s > alpha && !stopped) s = -search(depth - 1, -alpha - 1, -alpha, ply + 1, true);
      if (legal === 1 || (s > alpha && s < beta && !stopped)) s = -search(depth - 1, -beta, -alpha, ply + 1, true);
      unmake();
      if (stopped) return 0;
      if (s > best) { best = s; bestMove = m; }
      if (!ply && (legal === 1 || s > alpha)) { choice = m; effort = nodes - before; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) {
        if (quiet) {
          if (killers[ply]?.[0] !== m) killers[ply] = [m, killers[ply]?.[0] || 0];
          worked[index] = Math.min(1e6, worked[index] + depth * depth);
          for (const i of quiets) worked[i] = Math.max(-1e6, worked[i] - depth * depth);
        }
        break;
      }
      if (quiet) quiets.push(index);
    }
    if (!legal) return check ? -MATE + ply : 0;
    keep(slot, depth, best <= from && ttm || bestMove, best, ply, best <= from ? MOST : best >= beta ? LEAST : EXACT);
    return best;
  }

  /** A search from the root in a narrow window around the score expected, made wider as long as the score is outside. */
  function around(depth, score) {
    const wide = depth < 5 || Math.abs(score) > NEAR_MATE;
    for (let low = 30, high = 30; ; ) {
      const alpha = wide || low > 500 ? -INF : score - low, beta = wide || high > 500 ? INF : score + high;
      const s = search(depth, alpha, beta, 0, false);
      if (stopped || (s > alpha && s < beta)) return s;
      if (s <= alpha) low *= 3; else high *= 3;
    }
  }

  const written = (m) => sqName(mFrom(m)) + sqName(mTo(m)) + (mPro(m) ? " nbrq"[mPro(m) - 1] : "");
  function lineFrom(m, most) {
    const line = [];
    while (m && line.length < most && gen([], false).includes(m) && make(m)) {
      line.push(written(m));
      m = repeated() ? 0 : keptMove(h0 & TT_MASK);
    }
    for (const _ of line) unmake();
    return line;
  }

  function play(moves) {
    if (moves.length > PLIES - 256) throw new Error(`Too many moves: ${moves.length}`);
    for (const u of moves) {
      const m = gen([], false).find((x) => written(x) === u);
      if (!m || !make(m)) throw new Error(`Not a legal move: ${u}`);
    }
  }

  function clear() { ttKey.fill(0); ttMove.fill(0); ttFlag.fill(0); ttDepth.fill(0); ttScore.fill(0); }

  /** The best move of a position, or null when there is none.
   *  fen: the position. ms: the most time to think, less when the best move is clear. depth: the most moves to look ahead,
   *  in half moves. moves: the moves played since fen, as "e2e4", so repetitions are seen. tell: called with the result of
   *  each depth.
   *  The result has line (the best moves for both sides, the first one to play), cp (hundredths of a pawn) or mate (moves to
   *  mate), both from White's side, depth and nodes (the positions looked at). */
  function think(fen, { ms = 1000, depth: most = 60, moves = [], tell } = {}) {
    setFen(fen); play(moves);
    killers.length = 0; worked.fill(0); nodes = 0; stopped = false; choice = 0;
    const from = Date.now(), end = from + +ms;
    let best = 0, score = 0, depth = 0;
    const found = () => {
      const white = side ? -score : score, plies = MATE - Math.abs(score);
      return { ...(plies < 200 ? { mate: Math.sign(white) * Math.ceil(plies / 2) } : { cp: Math.round(white * .7) || 0 }), line: lineFrom(best, 8), depth, nodes };
    };
    for (let d = 1; !(d > Math.max(1, most)); d++) {
      const before = nodes;
      stopAt = d > 1 ? end : Infinity;
      const s = around(d, score);
      if (stopped) { best = choice; break; }
      if (!choice) return null;
      best = choice; score = s; depth = d;
      tell?.(found());
      if (Math.abs(s) > NEAR_MATE && MATE - Math.abs(s) <= d) break;
      if (d > 4 && Date.now() - from > ms * (1.35 - 1.2 * effort / (nodes - before))) break;
    }
    return found();
  }

  globalThis.rafflesia = {
    version: "0.2.0", think, clear, weights: WEIGHTS, phases: PHASE,
    evaluate: (fen) => { setFen(fen); return judge(); },
    perft: (fen, depth) => { setFen(fen); return perft(depth); },
  };
  if (typeof WorkerGlobalScope !== "undefined") self.onmessage = ({ data }) => self.postMessage(think(data.fen, data));
})();
