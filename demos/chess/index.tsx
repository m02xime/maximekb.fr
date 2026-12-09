"use client";

import { useEffect, useId, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { DemoProps } from "../_shared/types";
import { useAnimationFrame, useReducedMotion, useResponsiveCanvas } from "../_shared/hooks";
import { DemoButton, DemoStat, DemoToolbar } from "../_shared/DemoToolbar";
import {
  BISHOP,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  ROOK,
  START_FEN,
  colOf,
  fromFen,
  gameStatus,
  isTerminal,
  legalMoves,
  makeMove,
  moveLabel,
  rowOf,
  sqName,
  toFen,
  type Move,
  type Side,
  type Status,
} from "./rules";
import { runRequest, type AiRequest, type AiResponse } from "./ai";
import { drawBoard, geometry, makePalette, squareAt, type Geometry, type Palette } from "./draw";

type Level = 1 | 2 | 3;
type Game = { fens: string[]; moves: Move[] }; // moves[i] mène de fens[i] à fens[i + 1]
type Think = { nodes: number; ms: number };

const ANIM_MS = 180;
const NEW_GAME: Game = { fens: [START_FEN], moves: [] };

const TXT = {
  fr: {
    region: "Démo échecs contre l'IA",
    board: "Échiquier. Flèches pour déplacer le curseur, Entrée pour choisir une pièce puis sa case d'arrivée.",
    newGame: "Nouvelle partie",
    playWhite: "Jouer les blancs",
    playBlack: "Jouer les noirs",
    level: "Niveau",
    levels: { 1: "Facile", 2: "Moyen", 3: "Difficile" },
    promo: "Promotion",
    promos: { [QUEEN]: "Dame", [ROOK]: "Tour", [BISHOP]: "Fou", [KNIGHT]: "Cavalier" } as Record<number, string>,
    pieces: { [PAWN]: "pion", [KNIGHT]: "cavalier", [BISHOP]: "fou", [ROOK]: "tour", [QUEEN]: "dame", [KING]: "roi" } as Record<number, string>,
    pieceWhite: "blanc",
    pieceBlack: "noir",
    emptySq: "case vide",
    cursorAt: (sq: string, what: string) => `Curseur ${sq} : ${what}.`,
    selectedAt: (sq: string, n: number) => `Pièce ${sq} sélectionnée, ${n} coup${n > 1 ? "s" : ""} possible${n > 1 ? "s" : ""}.`,
    undo: "Annuler le coup",
    turn: "Tour",
    status: "Statut",
    nodes: "Positions évaluées",
    time: "Réflexion",
    white: "blancs",
    black: "noirs",
    yourTurn: (c: string) => `À vous de jouer (${c}).`,
    thinking: "L'IA réfléchit…",
    check: "Échec !",
    won: "Échec et mat : vous gagnez !",
    lost: "Échec et mat : l'IA gagne.",
    stalemate: "Pat : partie nulle.",
    fifty: "Nulle : règle des 50 coups.",
    material: "Nulle : matériel insuffisant.",
    repetition: "Nulle : triple répétition.",
    last: (who: string, m: string) => `${who} : ${m}.`,
    you: "Vous",
    ai: "IA",
    short: { play: "en jeu", check: "échec", checkmate: "mat", stalemate: "pat", fifty: "nulle", material: "nulle", repetition: "nulle" } as Record<Status, string>,
  },
  en: {
    region: "Chess vs AI demo",
    board: "Chessboard. Arrow keys move the cursor, Enter picks a piece and then its destination square.",
    newGame: "New game",
    playWhite: "Play white",
    playBlack: "Play black",
    level: "Level",
    levels: { 1: "Easy", 2: "Medium", 3: "Hard" },
    promo: "Promotion",
    promos: { [QUEEN]: "Queen", [ROOK]: "Rook", [BISHOP]: "Bishop", [KNIGHT]: "Knight" } as Record<number, string>,
    pieces: { [PAWN]: "pawn", [KNIGHT]: "knight", [BISHOP]: "bishop", [ROOK]: "rook", [QUEEN]: "queen", [KING]: "king" } as Record<number, string>,
    pieceWhite: "white",
    pieceBlack: "black",
    emptySq: "empty square",
    cursorAt: (sq: string, what: string) => `Cursor ${sq}: ${what}.`,
    selectedAt: (sq: string, n: number) => `Piece on ${sq} selected, ${n} possible move${n > 1 ? "s" : ""}.`,
    undo: "Undo move",
    turn: "Move",
    status: "Status",
    nodes: "Positions evaluated",
    time: "Thinking",
    white: "white",
    black: "black",
    yourTurn: (c: string) => `Your move (${c}).`,
    thinking: "The AI is thinking…",
    check: "Check!",
    won: "Checkmate: you win!",
    lost: "Checkmate: the AI wins.",
    stalemate: "Stalemate: draw.",
    fifty: "Draw: 50-move rule.",
    material: "Draw: insufficient material.",
    repetition: "Draw: threefold repetition.",
    last: (who: string, m: string) => `${who}: ${m}.`,
    you: "You",
    ai: "AI",
    short: { play: "playing", check: "check", checkmate: "mate", stalemate: "stalemate", fifty: "draw", material: "draw", repetition: "draw" } as Record<Status, string>,
  },
} as const;

export default function Demo({ lang }: DemoProps) {
  const t = TXT[lang === "fr" ? "fr" : "en"];
  const reduced = useReducedMotion();
  const [game, setGame] = useState<Game>(NEW_GAME);
  const [human, setHuman] = useState<Side>(1);
  const [level, setLevel] = useState<Level>(2);
  const [promo, setPromo] = useState<number>(QUEEN);
  const [selected, setSelected] = useState<number | null>(null);
  const [cursor, setCursor] = useState(52); // e2
  const [focused, setFocused] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [think, setThink] = useState<Think | null>(null);
  const [animating, setAnimating] = useState(false);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const statusId = useId();

  const canvasRef = useResponsiveCanvas(() => bump());
  const workerRef = useRef<Worker | null>(null);
  const workerBrokenRef = useRef(false);
  const reqRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const paletteRef = useRef<Palette | null>(null);
  const geomRef = useRef<Geometry | null>(null);
  const animRef = useRef<{ move: Move; start: number } | null>(null);
  const onResultRef = useRef<(res: AiResponse) => void>(() => {});
  const onFailRef = useRef<() => void>(() => {});

  // Position courante et dérivés (calcul pur, refait à chaque rendu : quelques dizaines de coups).
  const fen = game.fens[game.fens.length - 1];
  const pos = fromFen(fen);
  const status = gameStatus(pos, game.fens);
  const over = isTerminal(status);
  const legal = over ? [] : legalMoves(pos);
  const humanTurn = !over && !thinking && pos.side === human;
  const targets = humanTurn && selected !== null ? legal.filter((m) => m.from === selected) : [];
  const lastMove = game.moves.length ? game.moves[game.moves.length - 1] : null;
  const checkSq = status === "check" || status === "checkmate" ? pos.kings[pos.side === 1 ? 0 : 1] : null;

  const sideName = (s: Side) => (s === 1 ? t.white : t.black);
  let message: string;
  if (status === "checkmate") message = pos.side === human ? t.lost : t.won;
  else if (over) message = t[status as "stalemate" | "fifty" | "material" | "repetition"];
  else if (thinking) message = t.thinking;
  else message = (status === "check" ? t.check + " " : "") + t.yourTurn(sideName(human));
  const describe = (sq: number) => {
    const v = pos.board[sq] ?? 0;
    if (!v) return t.emptySq;
    const name = t.pieces[Math.abs(v)] ?? "";
    return lang === "fr" ? `${name} ${v > 0 ? t.pieceWhite : t.pieceBlack}` : `${v > 0 ? t.pieceWhite : t.pieceBlack} ${name}`;
  };
  const cursorText = focused
    ? t.cursorAt(sqName(cursor), describe(cursor)) + (selected !== null ? " " + t.selectedAt(sqName(selected), targets.length) : "")
    : "";
  const lastText = lastMove
    ? t.last(game.moves.length % 2 === (human === 1 ? 1 : 0) ? t.you : t.ai, moveLabel(lastMove)) + " "
    : "";
  const canUndo = thinking || game.fens.length > (human === -1 ? 2 : 1);

  function palette(): Palette {
    paletteRef.current ??= makePalette();
    return paletteRef.current;
  }

  function paint() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const anim = animRef.current;
    const progress = anim ? Math.min(1, (performance.now() - anim.start) / ANIM_MS) : 1;
    geomRef.current = drawBoard(canvas, palette(), {
      board: pos.board,
      flipped: human === -1,
      lastMove,
      selected: humanTurn ? selected : null,
      targets: targets.map((m) => ({ to: m.to, capture: m.captured !== 0 })),
      checkSq,
      cursor: focused ? cursor : null,
      anim: anim && progress < 1 ? { move: anim.move, t: progress } : null,
      banner: over ? message : null,
    });
  }

  useEffect(() => {
    paint();
  });

  useAnimationFrame(() => {
    const anim = animRef.current;
    if (!anim || performance.now() - anim.start >= ANIM_MS) {
      animRef.current = null;
      setAnimating(false);
    }
    paint();
  }, animating);

  // Démontage : on arrête tout calcul en cours.
  useEffect(
    () => () => {
      reqRef.current++;
      workerRef.current?.terminate();
      workerRef.current = null;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
    },
    [],
  );

  function animate(m: Move) {
    if (reduced) return; // prefers-reduced-motion : la pièce saute directement
    animRef.current = { move: m, start: performance.now() };
    setAnimating(true);
  }

  function applyAi(res: AiResponse) {
    if (res.id !== reqRef.current) return; // réponse périmée (annulation, nouvelle partie)
    timerRef.current = null;
    setThinking(false);
    setThink({ nodes: res.nodes, ms: res.ms });
    const mv = res.move;
    if (!mv) return;
    const p = fromFen(res.fen);
    const m = legalMoves(p).find((x) => x.from === mv.from && x.to === mv.to && x.promo === mv.promo);
    if (!m) return;
    makeMove(p, m);
    const next = toFen(p);
    setGame((g) => ({ fens: [...g.fens, next], moves: [...g.moves, m] }));
    animate(m);
  }

  function runOnMainThread(req: AiRequest) {
    // Repli sans worker : on laisse l'interface afficher « réfléchit » avant de calculer.
    timerRef.current = window.setTimeout(() => applyAi(runRequest(req)), 30);
  }

  function startAi(fenNow: string, depth: Level) {
    const req: AiRequest = { id: ++reqRef.current, fen: fenNow, depth };
    setThinking(true);
    // Les écouteurs du worker passent par des refs : ils appellent toujours la version courante.
    onResultRef.current = applyAi;
    onFailRef.current = () => {
      workerBrokenRef.current = true;
      workerRef.current?.terminate();
      workerRef.current = null;
      if (req.id === reqRef.current) runOnMainThread(req);
    };
    const w = workerRef.current ?? createWorker();
    if (w) w.postMessage(req);
    else runOnMainThread(req);
  }

  function createWorker(): Worker | null {
    if (workerBrokenRef.current || typeof Worker === "undefined") return null;
    try {
      const fresh = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      fresh.onmessage = (e: MessageEvent<AiResponse>) => onResultRef.current(e.data);
      fresh.onerror = (e) => {
        e.preventDefault();
        onFailRef.current();
      };
      workerRef.current = fresh;
      return fresh;
    } catch {
      workerBrokenRef.current = true;
      return null;
    }
  }

  function cancelAi() {
    reqRef.current++;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (thinking) {
      // Arrête le calcul en cours ; un nouveau worker sera créé au prochain coup.
      workerRef.current?.terminate();
      workerRef.current = null;
    }
    setThinking(false);
  }

  function newGame(side: Side) {
    cancelAi();
    animRef.current = null;
    setHuman(side);
    setGame(NEW_GAME);
    setSelected(null);
    setThink(null);
    setCursor(side === 1 ? 52 : 12); // e2 / e7
    if (side === -1) startAi(START_FEN, level);
  }

  function undo() {
    const wasThinking = thinking;
    cancelAi();
    animRef.current = null;
    let n = game.fens.length;
    if (n <= 1) return;
    n--;
    if (!wasThinking) while (n > 1 && fromFen(game.fens[n - 1]).side !== human) n--;
    const fens = game.fens.slice(0, n);
    setGame({ fens, moves: game.moves.slice(0, n - 1) });
    setSelected(null);
    const back = fromFen(fens[n - 1]);
    if (back.side !== human && !isTerminal(gameStatus(back, fens))) startAi(fens[n - 1], level);
  }

  function playHuman(m: Move) {
    const p = fromFen(fen);
    makeMove(p, m);
    const next = toFen(p);
    const fens = [...game.fens, next];
    setGame({ fens, moves: [...game.moves, m] });
    setSelected(null);
    animate(m);
    if (!isTerminal(gameStatus(p, fens))) startAi(next, level);
  }

  function pick(sq: number) {
    setCursor(sq);
    if (!humanTurn) return;
    if (selected !== null) {
      const cands = legal.filter((m) => m.from === selected && m.to === sq);
      if (cands.length) {
        playHuman(cands.find((m) => m.promo === promo) ?? cands[0]);
        return;
      }
    }
    setSelected(pos.board[sq] * human > 0 && sq !== selected ? sq : null);
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const g = geomRef.current ?? geometry(rect.width, rect.height, human === -1);
    const sq = squareAt(g, e.clientX - rect.left, e.clientY - rect.top);
    if (sq !== null) pick(sq);
  }

  function onKeyDown(e: KeyboardEvent<HTMLCanvasElement>) {
    const flip = human === -1 ? -1 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowUp: [-flip, 0],
      ArrowDown: [flip, 0],
      ArrowLeft: [0, -flip],
      ArrowRight: [0, flip],
    };
    const d = delta[e.key];
    if (d) {
      e.preventDefault();
      const r = Math.min(7, Math.max(0, rowOf(cursor) + d[0]));
      const c = Math.min(7, Math.max(0, colOf(cursor) + d[1]));
      setCursor(r * 8 + c);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(cursor);
    } else if (e.key === "Escape") {
      setSelected(null);
    }
  }

  return (
    <div role="group" aria-label={t.region}>
      <canvas
        ref={canvasRef}
        className="d-canvas"
        role="application"
        tabIndex={0}
        aria-label={t.board}
        aria-describedby={statusId}
        style={{ aspectRatio: "1 / 1", maxHeight: "min(70vh, 640px)", cursor: humanTurn ? "pointer" : "default", outlineOffset: -2 }}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {/* Case du curseur et pièce choisie, annoncées aux lecteurs d'écran (le canvas ne les montre qu'en image). */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {cursorText}
      </span>
      <DemoToolbar>
        <DemoButton onClick={() => newGame(human)}>{t.newGame}</DemoButton>
        <DemoButton onClick={() => newGame(1)} pressed={human === 1}>
          {t.playWhite}
        </DemoButton>
        <DemoButton onClick={() => newGame(-1)} pressed={human === -1}>
          {t.playBlack}
        </DemoButton>
        <label>
          {t.level}
          <select className="d-btn" value={level} onChange={(e) => setLevel(Number(e.target.value) as Level)}>
            {([1, 2, 3] as const).map((l) => (
              <option key={l} value={l}>
                {t.levels[l]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.promo}
          <select className="d-btn" value={promo} onChange={(e) => setPromo(Number(e.target.value))}>
            {[QUEEN, ROOK, BISHOP, KNIGHT].map((p) => (
              <option key={p} value={p}>
                {t.promos[p]}
              </option>
            ))}
          </select>
        </label>
        {canUndo && <DemoButton onClick={undo}>{t.undo}</DemoButton>}
        <DemoStat label={t.turn} value={pos.fullmove} />
        <DemoStat label={t.status} value={t.short[status]} />
        <DemoStat label={t.nodes} value={think ? think.nodes.toLocaleString(lang) : "—"} />
        <DemoStat label={t.time} value={think ? `${Math.round(think.ms)} ms` : "—"} />
        <span id={statusId} role="status" aria-live="polite" style={{ flexBasis: "100%", color: "var(--ink)" }}>
          {lastText}
          {message}
        </span>
      </DemoToolbar>
    </div>
  );
}
