import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  KING,
  START_FEN,
  fromFen,
  gameStatus,
  inCheck,
  isAttacked,
  legalMoves,
  makeMove,
  perft,
  pseudoMoves,
  sqFromName,
  toFen,
  unmakeMove,
  type Side,
} from "@/demos/chess/rules";
import { MATE, searchBest } from "@/demos/chess/ai";
import { meta } from "@/demos/chess/meta";

const KIWIPETE = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
// Position 3 du wiki CPW (prises en passant, échecs à la découverte).
const POS3 = "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1";
// Position 4 (promotions, roques, échecs).
const POS4 = "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1";

describe("règles : perft", () => {
  it("position initiale : 20 / 400 / 8902", () => {
    const pos = fromFen(START_FEN);
    expect(perft(pos, 1)).toBe(20);
    expect(perft(pos, 2)).toBe(400);
    expect(perft(pos, 3)).toBe(8902);
    expect(toFen(pos)).toBe(START_FEN); // make/unmake restaure tout
  });

  it("Kiwipete (roques, en passant, promotions) : 48 / 2039", () => {
    const pos = fromFen(KIWIPETE);
    expect(perft(pos, 1)).toBe(48);
    expect(perft(pos, 2)).toBe(2039);
    expect(toFen(pos)).toBe(KIWIPETE);
  });

  it("positions 3 et 4 du CPW", () => {
    expect(perft(fromFen(POS3), 1)).toBe(14);
    expect(perft(fromFen(POS3), 2)).toBe(191);
    expect(perft(fromFen(POS3), 3)).toBe(2812);
    expect(perft(fromFen(POS4), 1)).toBe(6);
    expect(perft(fromFen(POS4), 2)).toBe(264);
    expect(perft(fromFen(POS4), 3)).toBe(9467);
  });

  it("FEN aller-retour", () => {
    for (const f of [START_FEN, KIWIPETE, POS3, POS4]) expect(toFen(fromFen(f))).toBe(f);
  });
});

describe("règles : statuts", () => {
  it("mat du berger, pat, roque interdit à travers un échec", () => {
    const mate = fromFen("r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4");
    expect(gameStatus(mate)).toBe("checkmate");
    const stale = fromFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(gameStatus(stale)).toBe("stalemate");
    // La tour noire en f8 contrôle f1 : petit roque impossible, grand roque possible.
    const pos = fromFen("5r1k/8/8/8/8/8/8/R3K2R w KQ - 0 1");
    const castles = legalMoves(pos).filter((m) => m.from === sqFromName("e1") && Math.abs(m.to - m.from) === 2);
    expect(castles.map((m) => m.to)).toEqual([sqFromName("c1")]);
  });

  it("promotion : quatre pièces au choix", () => {
    const pos = fromFen("8/P6k/8/8/8/8/8/K7 w - - 0 1");
    const promos = legalMoves(pos).filter((m) => m.from === sqFromName("a7"));
    expect(promos.map((m) => m.promo).sort()).toEqual([2, 3, 4, 5]);
  });
});

describe("règles : propriété sur parties aléatoires", () => {
  it("après un coup légal, le roi du joueur n'est jamais en prise ; un seul roi par camp", () => {
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 120 }), (picks) => {
        const pos = fromFen(START_FEN);
        const history: string[] = [];
        for (const pick of picks) {
          const moves = legalMoves(pos);
          if (moves.length === 0) {
            expect(["checkmate", "stalemate"]).toContain(gameStatus(pos));
            break;
          }
          const m = moves[pick % moves.length];
          const mover: Side = pos.side;
          const before = toFen(pos);
          const u = makeMove(pos, m);
          // Le roi de celui qui vient de jouer n'est pas attaquable.
          expect(isAttacked(pos, pos.kings[mover === 1 ? 0 : 1], (-mover) as Side)).toBe(false);
          // Aucun coup pseudo-légal ne capture un roi.
          for (const r of pseudoMoves(pos)) expect(Math.abs(r.captured)).not.toBe(KING);
          const whiteKings = pos.board.filter((p) => p === KING).length;
          const blackKings = pos.board.filter((p) => p === -KING).length;
          expect([whiteKings, blackKings]).toEqual([1, 1]);
          expect(pos.board[pos.kings[0]]).toBe(KING);
          expect(pos.board[pos.kings[1]]).toBe(-KING);
          // unmake rétablit exactement la position, puis on rejoue le coup.
          unmakeMove(pos, m, u);
          expect(toFen(pos)).toBe(before);
          makeMove(pos, m);
          history.push(toFen(pos));
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe("IA", () => {
  it("trouve un mat en 1 à toutes les profondeurs", () => {
    const cases: [string, string, string][] = [
      ["r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4", "f3", "f7"], // mat du berger
      ["6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", "a1", "a8"], // mat du couloir
      ["r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1", "a8", "a1"], // côté noir
    ];
    for (const [fen, from, to] of cases) {
      for (const depth of [1, 2, 3]) {
        const pos = fromFen(fen);
        const r = searchBest(pos, depth);
        expect(r.move && [r.move.from, r.move.to]).toEqual([sqFromName(from), sqFromName(to)]);
        expect(r.score).toBeGreaterThan(MATE - 10);
        expect(r.nodes).toBeGreaterThan(0);
        expect(toFen(pos)).toBe(fen); // la recherche ne modifie pas la position
        makeMove(pos, r.move!);
        expect(gameStatus(pos)).toBe("checkmate");
        expect(inCheck(pos)).toBe(true);
      }
    }
  });

  it("prend une dame offerte et renvoie toujours un coup légal", () => {
    const pos = fromFen("4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1");
    const r = searchBest(pos, 2);
    expect(r.move && [r.move.from, r.move.to]).toEqual([sqFromName("e4"), sqFromName("d5")]);
    const start = fromFen(START_FEN);
    const m = searchBest(start, 3).move!;
    expect(legalMoves(start).some((x) => x.from === m.from && x.to === m.to)).toBe(true);
  });
});

describe("fiche", () => {
  it("meta cohérente", () => {
    expect(meta.id).toBe("chess");
    expect(meta.origin.project).toBe("chessIA");
    expect(meta.accent).toBe("blue");
    for (const k of ["fr", "en"] as const) {
      expect(meta.title[k].length).toBeGreaterThan(0);
      expect(meta.origin.note[k].length).toBeGreaterThan(20);
    }
  });
});
