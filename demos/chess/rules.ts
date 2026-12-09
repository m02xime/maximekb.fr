/**
 * Règles des échecs, sans DOM : plateau 64 cases (index 0 = a8, 63 = h1),
 * pièces signées (positif = blancs, négatif = noirs), make/unmake réversibles.
 */

export const EMPTY = 0;
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

export type Side = 1 | -1;

export const F_NORMAL = 0;
export const F_DOUBLE = 1;
export const F_EP = 2;
export const F_CASTLE = 3;

/** piece et captured sont signés ; promo est un type de pièce (non signé) ou 0. */
export type Move = { from: number; to: number; piece: number; captured: number; promo: number; flag: number };

export type Position = {
  board: Int8Array;
  side: Side;
  castling: number; // 1 = K, 2 = Q, 4 = k, 8 = q
  ep: number; // case cible de prise en passant, -1 sinon
  halfmove: number;
  fullmove: number;
  kings: [number, number]; // [blanc, noir]
};

export type Undo = { castling: number; ep: number; halfmove: number; k0: number; k1: number };

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const LETTERS = " pnbrqk";
const ki = (s: Side) => (s === 1 ? 0 : 1);

export const rowOf = (sq: number) => sq >> 3;
export const colOf = (sq: number) => sq & 7;

export function sqName(sq: number): string {
  return "abcdefgh"[sq & 7] + String(8 - (sq >> 3));
}

export function sqFromName(name: string): number {
  const file = name.charCodeAt(0) - 97;
  const rank = name.charCodeAt(1) - 48;
  if (file < 0 || file > 7 || rank < 1 || rank > 8) throw new Error(`case invalide : ${name}`);
  return (8 - rank) * 8 + file;
}

export function fromFen(fen: string): Position {
  const [placement = "", side = "w", cast = "-", ep = "-", half = "0", full = "1"] = fen.trim().split(/\s+/);
  const board = new Int8Array(64);
  const kings: [number, number] = [-1, -1];
  let sq = 0;
  for (const ch of placement) {
    if (ch === "/") continue;
    if (ch >= "1" && ch <= "8") {
      sq += Number(ch);
      continue;
    }
    const t = LETTERS.indexOf(ch.toLowerCase());
    if (t < 1 || sq > 63) throw new Error(`FEN invalide : ${fen}`);
    const v = ch === ch.toUpperCase() ? t : -t;
    board[sq] = v;
    if (t === KING) kings[v > 0 ? 0 : 1] = sq;
    sq++;
  }
  if (sq !== 64 || kings[0] < 0 || kings[1] < 0) throw new Error(`FEN invalide : ${fen}`);
  let castling = 0;
  if (cast.includes("K")) castling |= 1;
  if (cast.includes("Q")) castling |= 2;
  if (cast.includes("k")) castling |= 4;
  if (cast.includes("q")) castling |= 8;
  return {
    board,
    side: side === "b" ? -1 : 1,
    castling,
    ep: ep === "-" ? -1 : sqFromName(ep),
    halfmove: Number(half) || 0,
    fullmove: Number(full) || 1,
    kings,
  };
}

export function toFen(pos: Position): string {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = pos.board[r * 8 + c];
      if (p === 0) {
        empty++;
        continue;
      }
      if (empty) out += empty;
      empty = 0;
      const l = LETTERS[Math.abs(p)];
      out += p > 0 ? l.toUpperCase() : l;
    }
    if (empty) out += empty;
    if (r < 7) out += "/";
  }
  let cast = "";
  if (pos.castling & 1) cast += "K";
  if (pos.castling & 2) cast += "Q";
  if (pos.castling & 4) cast += "k";
  if (pos.castling & 8) cast += "q";
  return `${out} ${pos.side === 1 ? "w" : "b"} ${cast || "-"} ${pos.ep < 0 ? "-" : sqName(pos.ep)} ${pos.halfmove} ${pos.fullmove}`;
}

const KN: ReadonlyArray<readonly [number, number]> = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1],
];
const KG: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1],
];
const DIAG: ReadonlyArray<readonly [number, number]> = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTH: ReadonlyArray<readonly [number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

/** La case sq est-elle attaquée par le camp `by` ? */
export function isAttacked(pos: Position, sq: number, by: Side): boolean {
  const b = pos.board;
  const r = sq >> 3;
  const c = sq & 7;
  // Un pion blanc attaque vers le haut (rang -1) : il se trouve donc une rangée plus bas.
  const pr = r + by;
  if (pr >= 0 && pr < 8) {
    if (c > 0 && b[pr * 8 + c - 1] === by * PAWN) return true;
    if (c < 7 && b[pr * 8 + c + 1] === by * PAWN) return true;
  }
  for (const [dr, dc] of KN) {
    const nr = r + dr;
    const nc = c + dc;
    if (inside(nr, nc) && b[nr * 8 + nc] === by * KNIGHT) return true;
  }
  for (const [dr, dc] of KG) {
    const nr = r + dr;
    const nc = c + dc;
    if (inside(nr, nc) && b[nr * 8 + nc] === by * KING) return true;
  }
  for (const [dr, dc] of DIAG) {
    let nr = r + dr;
    let nc = c + dc;
    while (inside(nr, nc)) {
      const p = b[nr * 8 + nc];
      if (p !== 0) {
        if (p === by * BISHOP || p === by * QUEEN) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  for (const [dr, dc] of ORTH) {
    let nr = r + dr;
    let nc = c + dc;
    while (inside(nr, nc)) {
      const p = b[nr * 8 + nc];
      if (p !== 0) {
        if (p === by * ROOK || p === by * QUEEN) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return false;
}

export function inCheck(pos: Position, side: Side = pos.side): boolean {
  return isAttacked(pos, pos.kings[ki(side)], -side as Side);
}

const PROMOS = [QUEEN, ROOK, BISHOP, KNIGHT];

/** Coups pseudo-légaux (le roi peut rester en échec). capturesOnly : captures et promotions. */
export function pseudoMoves(pos: Position, capturesOnly = false): Move[] {
  const list: Move[] = [];
  const b = pos.board;
  const us = pos.side;

  const push = (from: number, to: number, piece: number, captured: number, flag: number) =>
    list.push({ from, to, piece, captured, promo: 0, flag });

  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p * us <= 0) continue;
    const t = Math.abs(p);
    const r = sq >> 3;
    const c = sq & 7;

    if (t === PAWN) {
      const dir = -us; // les blancs montent (rangée décroissante)
      const nr = r + dir;
      const promoRow = us === 1 ? 0 : 7;
      const startRow = us === 1 ? 6 : 1;
      const pawnMove = (to: number, captured: number, flag: number) => {
        if (nr === promoRow) for (const promo of PROMOS) list.push({ from: sq, to, piece: p, captured, promo, flag });
        else push(sq, to, p, captured, flag);
      };
      const fwd = nr * 8 + c;
      if (b[fwd] === 0 && (!capturesOnly || nr === promoRow)) {
        pawnMove(fwd, 0, F_NORMAL);
        const dbl = fwd + dir * 8;
        if (!capturesOnly && r === startRow && b[dbl] === 0) push(sq, dbl, p, 0, F_DOUBLE);
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc;
        if (nc < 0 || nc > 7) continue;
        const to = nr * 8 + nc;
        const target = b[to];
        if (target * us < 0) pawnMove(to, target, F_NORMAL);
        else if (to === pos.ep && target === 0) push(sq, to, p, -us * PAWN, F_EP);
      }
      continue;
    }

    if (t === KNIGHT || t === KING) {
      for (const [dr, dc] of t === KNIGHT ? KN : KG) {
        const nr = r + dr;
        const nc = c + dc;
        if (!inside(nr, nc)) continue;
        const to = nr * 8 + nc;
        const target = b[to];
        if (target * us > 0 || (capturesOnly && target === 0)) continue;
        push(sq, to, p, target, F_NORMAL);
      }
      if (t === KING && !capturesOnly) castles(pos, sq, list);
      continue;
    }

    const dirs = t === BISHOP ? DIAG : t === ROOK ? ORTH : [...DIAG, ...ORTH];
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inside(nr, nc)) {
        const to = nr * 8 + nc;
        const target = b[to];
        if (target * us > 0) break;
        if (target !== 0 || !capturesOnly) push(sq, to, p, target, F_NORMAL);
        if (target !== 0) break;
        nr += dr;
        nc += dc;
      }
    }
  }
  return list;
}

function castles(pos: Position, kingSq: number, list: Move[]) {
  const b = pos.board;
  const us = pos.side;
  const them = -us as Side;
  const base = us === 1 ? 56 : 0; // a1 ou a8
  const e = base + 4;
  if (kingSq !== e) return;
  const kBit = us === 1 ? 1 : 4;
  const qBit = us === 1 ? 2 : 8;
  if (
    pos.castling & kBit &&
    b[e + 1] === 0 &&
    b[e + 2] === 0 &&
    b[e + 3] === us * ROOK &&
    !isAttacked(pos, e, them) &&
    !isAttacked(pos, e + 1, them) &&
    !isAttacked(pos, e + 2, them)
  ) {
    list.push({ from: e, to: e + 2, piece: us * KING, captured: 0, promo: 0, flag: F_CASTLE });
  }
  if (
    pos.castling & qBit &&
    b[e - 1] === 0 &&
    b[e - 2] === 0 &&
    b[e - 3] === 0 &&
    b[e - 4] === us * ROOK &&
    !isAttacked(pos, e, them) &&
    !isAttacked(pos, e - 1, them) &&
    !isAttacked(pos, e - 2, them)
  ) {
    list.push({ from: e, to: e - 2, piece: us * KING, captured: 0, promo: 0, flag: F_CASTLE });
  }
}

// Droits de roque conservés quand une pièce quitte ou arrive sur ces cases.
const CASTLE_MASK = new Uint8Array(64).fill(15);
CASTLE_MASK[60] = 12; // e1
CASTLE_MASK[63] = 14; // h1
CASTLE_MASK[56] = 13; // a1
CASTLE_MASK[4] = 3; // e8
CASTLE_MASK[7] = 11; // h8
CASTLE_MASK[0] = 7; // a8

function rookShift(to: number): [number, number] | null {
  switch (to) {
    case 62: return [63, 61];
    case 58: return [56, 59];
    case 6: return [7, 5];
    case 2: return [0, 3];
    default: return null;
  }
}

export function makeMove(pos: Position, m: Move): Undo {
  const u: Undo = { castling: pos.castling, ep: pos.ep, halfmove: pos.halfmove, k0: pos.kings[0], k1: pos.kings[1] };
  const b = pos.board;
  const us = pos.side;
  b[m.from] = 0;
  if (m.flag === F_EP) b[m.to + 8 * us] = 0;
  b[m.to] = m.promo ? us * m.promo : m.piece;
  if (m.flag === F_CASTLE) {
    const rs = rookShift(m.to);
    if (rs) {
      b[rs[1]] = b[rs[0]];
      b[rs[0]] = 0;
    }
  }
  if (Math.abs(m.piece) === KING) pos.kings[ki(us)] = m.to;
  pos.castling &= CASTLE_MASK[m.from] & CASTLE_MASK[m.to];
  pos.ep = m.flag === F_DOUBLE ? (m.from + m.to) >> 1 : -1;
  pos.halfmove = Math.abs(m.piece) === PAWN || m.captured ? 0 : pos.halfmove + 1;
  if (us === -1) pos.fullmove++;
  pos.side = -us as Side;
  return u;
}

export function unmakeMove(pos: Position, m: Move, u: Undo) {
  const us = -pos.side as Side;
  const b = pos.board;
  pos.side = us;
  b[m.from] = m.piece;
  if (m.flag === F_EP) {
    b[m.to] = 0;
    b[m.to + 8 * us] = m.captured;
  } else {
    b[m.to] = m.captured;
  }
  if (m.flag === F_CASTLE) {
    const rs = rookShift(m.to);
    if (rs) {
      b[rs[0]] = b[rs[1]];
      b[rs[1]] = 0;
    }
  }
  pos.castling = u.castling;
  pos.ep = u.ep;
  pos.halfmove = u.halfmove;
  pos.kings[0] = u.k0;
  pos.kings[1] = u.k1;
  if (us === -1) pos.fullmove--;
}

/** Le coup qu'on vient de jouer a-t-il laissé le roi du camp `mover` en prise ? */
export function leftKingInCheck(pos: Position, mover: Side): boolean {
  return isAttacked(pos, pos.kings[ki(mover)], -mover as Side);
}

export function legalMoves(pos: Position, capturesOnly = false): Move[] {
  const out: Move[] = [];
  const us = pos.side;
  for (const m of pseudoMoves(pos, capturesOnly)) {
    const u = makeMove(pos, m);
    if (!leftKingInCheck(pos, us)) out.push(m);
    unmakeMove(pos, m, u);
  }
  return out;
}

export function perft(pos: Position, depth: number): number {
  if (depth === 0) return 1;
  const us = pos.side;
  let n = 0;
  for (const m of pseudoMoves(pos)) {
    const u = makeMove(pos, m);
    if (!leftKingInCheck(pos, us)) n += depth === 1 ? 1 : perft(pos, depth - 1);
    unmakeMove(pos, m, u);
  }
  return n;
}

export function applyMove(pos: Position, m: Move): Position {
  const p = clonePosition(pos);
  makeMove(p, m);
  return p;
}

export function clonePosition(pos: Position): Position {
  return { ...pos, board: pos.board.slice(), kings: [pos.kings[0], pos.kings[1]] };
}

export function insufficientMaterial(pos: Position): boolean {
  let minors = 0;
  for (const p of pos.board) {
    const t = Math.abs(p);
    if (t === PAWN || t === ROOK || t === QUEEN) return false;
    if (t === KNIGHT || t === BISHOP) minors++;
  }
  return minors <= 1;
}

export type Status = "play" | "check" | "checkmate" | "stalemate" | "fifty" | "material" | "repetition";

export function isTerminal(s: Status): boolean {
  return s !== "play" && s !== "check";
}

/** Statut de la position ; `history` (FEN successives) sert à détecter la triple répétition. */
export function gameStatus(pos: Position, history: readonly string[] = []): Status {
  const hasMove = legalMoves(pos).length > 0;
  const check = inCheck(pos);
  if (!hasMove) return check ? "checkmate" : "stalemate";
  if (pos.halfmove >= 100) return "fifty";
  if (insufficientMaterial(pos)) return "material";
  if (history.length >= 5) {
    const key = (f: string) => f.split(" ").slice(0, 3).join(" ");
    const now = key(toFen(pos));
    let n = 0;
    for (const f of history) if (key(f) === now) n++;
    if (n >= 3) return "repetition";
  }
  return check ? "check" : "play";
}

/** Notation coordonnée lisible : e2-e4, e7xd8=Q, O-O. */
export function moveLabel(m: Move): string {
  if (m.flag === F_CASTLE) return (m.to & 7) === 6 ? "O-O" : "O-O-O";
  const sep = m.captured ? "x" : "-";
  const promo = m.promo ? "=" + "  NBRQ"[m.promo] : "";
  return sqName(m.from) + sep + sqName(m.to) + promo;
}
