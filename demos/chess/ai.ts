/**
 * IA : negamax alpha-bêta + recherche de calme (captures), évaluation matérielle
 * et tables de position simples. Sans DOM : tourne dans un Web Worker ou sur le thread principal.
 */
import {
  KING,
  KNIGHT,
  PAWN,
  ROOK,
  fromFen,
  inCheck,
  leftKingInCheck,
  makeMove,
  pseudoMoves,
  unmakeMove,
  type Move,
  type Position,
} from "./rules";

export const MATE = 100000;
const VAL = [0, 100, 320, 330, 500, 900, 0];
const MAX_QDEPTH = 6;

// Tables vues des blancs, index 0 = a8 (lecture naturelle). Noirs : case ^ 56.
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];
const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];
const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];
const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];
const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];
const PST_KING_MID = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];
const PST_KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];
const PST: (number[] | null)[] = [null, PST_PAWN, PST_KNIGHT, PST_BISHOP, PST_ROOK, PST_QUEEN, null];

/** Évaluation en centipions, du point de vue du camp au trait. */
export function evaluate(pos: Position): number {
  const b = pos.board;
  let score = 0;
  let heavy = 0; // matériel hors pions et rois : sert à repérer la finale
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p === 0) continue;
    const t = Math.abs(p);
    if (t !== PAWN && t !== KING) heavy += VAL[t];
    const table = PST[t];
    const idx = p > 0 ? sq : sq ^ 56;
    const v = VAL[t] + (table ? table[idx] : 0);
    score += p > 0 ? v : -v;
  }
  const endgame = heavy <= 2 * (VAL[ROOK] + VAL[KNIGHT]);
  const king = endgame ? PST_KING_END : PST_KING_MID;
  score += king[pos.kings[0]] - king[pos.kings[1] ^ 56];
  return score * pos.side;
}

function orderScore(m: Move): number {
  let s = 0;
  if (m.captured) s += 10000 + 10 * VAL[Math.abs(m.captured)] - VAL[Math.abs(m.piece)];
  if (m.promo) s += 9000 + VAL[m.promo];
  return s;
}

/** Captures (MVV-LVA) et promotions d'abord ; tri stable pour le reste. */
export function orderMoves(moves: Move[]): Move[] {
  return moves
    .map((m, i) => ({ m, s: orderScore(m), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.m);
}

type Ctx = { nodes: number; maxPly: number };

function quiesce(pos: Position, alpha: number, beta: number, ctx: Ctx, qd: number): number {
  ctx.nodes++;
  const stand = evaluate(pos);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (qd >= MAX_QDEPTH) return alpha;
  const us = pos.side;
  for (const m of orderMoves(pseudoMoves(pos, true))) {
    const u = makeMove(pos, m);
    if (leftKingInCheck(pos, us)) {
      unmakeMove(pos, m, u);
      continue;
    }
    const score = -quiesce(pos, -beta, -alpha, ctx, qd + 1);
    unmakeMove(pos, m, u);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(pos: Position, depth: number, alpha: number, beta: number, ply: number, ctx: Ctx): number {
  if (pos.halfmove >= 100) return 0;
  if (depth <= 0) {
    // Extension d'échec : un roi en échec n'est jamais « calme » (permet de voir les mats).
    if (ply < ctx.maxPly && inCheck(pos)) depth = 1;
    else return quiesce(pos, alpha, beta, ctx, 0);
  }
  ctx.nodes++;
  const us = pos.side;
  let legal = 0;
  for (const m of orderMoves(pseudoMoves(pos))) {
    const u = makeMove(pos, m);
    if (leftKingInCheck(pos, us)) {
      unmakeMove(pos, m, u);
      continue;
    }
    legal++;
    const score = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, ctx);
    unmakeMove(pos, m, u);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  if (legal === 0) return inCheck(pos) ? -MATE + ply : 0;
  return alpha;
}

export type SearchResult = { move: Move | null; score: number; nodes: number };

/**
 * Meilleur coup à profondeur `depth` (1 = facile, 2 = moyen, 3 = difficile).
 * `rng` (facultatif) mélange les coups équivalents pour varier les parties.
 */
export function searchBest(pos: Position, depth: number, rng?: () => number): SearchResult {
  const ctx: Ctx = { nodes: 0, maxPly: depth + 6 };
  const us = pos.side;
  let moves = pseudoMoves(pos);
  if (rng) {
    for (let i = moves.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [moves[i], moves[j]] = [moves[j], moves[i]];
    }
  }
  moves = orderMoves(moves);
  let best: Move | null = null;
  let alpha = -MATE - 1;
  const beta = MATE + 1;
  for (const m of moves) {
    const u = makeMove(pos, m);
    if (leftKingInCheck(pos, us)) {
      unmakeMove(pos, m, u);
      continue;
    }
    const score = -negamax(pos, depth - 1, -beta, -alpha, 1, ctx);
    unmakeMove(pos, m, u);
    if (best === null || score > alpha) {
      alpha = score;
      best = m;
    }
  }
  ctx.nodes++;
  return { move: best, score: best ? alpha : inCheck(pos) ? -MATE : 0, nodes: ctx.nodes };
}

/** Messages échangés avec le worker. */
export type AiRequest = { id: number; fen: string; depth: number };
export type AiResponse = {
  id: number;
  fen: string;
  move: { from: number; to: number; promo: number } | null;
  nodes: number;
  ms: number;
};

export function runRequest(req: AiRequest): AiResponse {
  const t0 = performance.now();
  const r = searchBest(fromFen(req.fen), req.depth, Math.random);
  const move = r.move ? { from: r.move.from, to: r.move.to, promo: r.move.promo } : null;
  return { id: req.id, fen: req.fen, move, nodes: r.nodes, ms: performance.now() - t0 };
}

