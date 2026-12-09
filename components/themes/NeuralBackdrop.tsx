"use client";

import { useEffect, useRef } from "react";
import { readThemeColors, useReducedMotion } from "@/demos/_shared/hooks";
import { useTheme } from "@/lib/useTheme";
import { predict } from "./mlp";
import { createScene, layout, moveDots, networkBox, poke, settle, SIZES, stepScene, toInput, toScreen, type Scene } from "./neural";

export type NeuralLabels = {
  /** « réseau {sizes} · {steps} pas · perte {loss} · {samples} exemples » */
  hud: string;
  hint: string;
};

/**
 * Fond du thème Neural : un vrai perceptron multicouche qui apprend en direct.
 * - En fond, sa frontière de décision (bleu = classe 1, rose = classe 0) et ses exemples d'entraînement.
 * - Par-dessus, le réseau lui-même : poids (bleu positif, rose négatif), activations, impulsions.
 * - Le pointeur est l'entrée du réseau. Les points se rangent : roses à gauche, bleus à droite.
 * - Un clic sur le fond ajoute un point et inverse la couleur de tous les autres, qui traversent l'écran.
 * Monté seulement sur ce thème ; sans animation si l'utilisateur en demande moins.
 */
export function NeuralBackdrop({ labels, locale }: { labels: NeuralLabels; locale: string }) {
  const theme = useTheme();
  return theme === "neural" ? <NeuralCanvas labels={labels} locale={locale} /> : null;
}

type RGB = [number, number, number];
/** Opacité du fond : chaque zone est franchement rose ou bleue, la fenêtre reste lisible par-dessus. */
const FIELD_ALPHA = Math.round(255 * 0.3);
function toRgb(color: string, fallback: RGB): RGB {
  const m = color.match(/^#([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function NeuralCanvas({ labels, locale }: { labels: NeuralLabels; locale: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = wrap.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !box || !ctx) return;
    const colors = readThemeColors();
    const pos = toRgb(colors.blue, [92, 225, 230]); // classe 1
    const neg = toRgb(colors.coral, [255, 122, 182]); // classe 0
    const rgba = (c: RGB, a: number) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;
    const num = new Intl.NumberFormat(locale);
    const loss = new Intl.NumberFormat(locale, { minimumFractionDigits: 3, maximumFractionDigits: 3 });

    const scene: Scene = createScene(Math.random);
    let pointer: { x: number; y: number } | null = null;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let nodes = layout(SIZES, 1, 1);
    let raf = 0;
    let frame = 0;
    let last = performance.now();

    // Frontière de décision : petite grille calculée par le réseau, agrandie avec lissage.
    const field = document.createElement("canvas");
    const fctx = field.getContext("2d")!;
    const paintField = () => {
      const cols = 64;
      const rows = Math.max(8, Math.round((cols * h) / Math.max(1, w)));
      if (field.width !== cols || field.height !== rows) {
        field.width = cols;
        field.height = rows;
      }
      const img = fctx.createImageData(cols, rows);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const p = predict(scene.mlp, ((c + 0.5) / cols) * 2 - 1, ((r + 0.5) / rows) * 2 - 1);
          const col = p > 0.5 ? pos : neg;
          const k = (r * cols + c) * 4;
          img.data[k] = col[0];
          img.data[k + 1] = col[1];
          img.data[k + 2] = col[2];
          img.data[k + 3] = FIELD_ALPHA;
        }
      fctx.putImageData(img, 0, 0);
    };

    const updateHud = () => {
      box.dataset.steps = String(scene.steps);
      box.dataset.samples = String(scene.data.length);
      if (hudRef.current)
        hudRef.current.textContent = labels.hud
          .replace("{sizes}", SIZES.join("·"))
          .replace("{steps}", num.format(scene.steps))
          .replace("{loss}", loss.format(scene.loss))
          .replace("{samples}", num.format(scene.data.length));
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (frame % 3 === 0) paintField();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(field, 0, 0, w, h);

      // exemples d'entraînement
      for (const s of scene.data) {
        const p = toScreen(s.x, s.y, w, h);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = rgba(s.label ? pos : neg, 1);
        ctx.strokeStyle = colors.ink;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // la sonde nourrit les deux neurones d'entrée
      const probe = toScreen(scene.probe.x, scene.probe.y, w, h);
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.violet;
      ctx.globalAlpha = 0.25;
      for (const n of nodes[0]!) {
        ctx.beginPath();
        ctx.moveTo(probe.x, probe.y);
        ctx.lineTo(n.x, n.y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const out = scene.acts.at(-1)![0]!;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = rgba(out > 0.5 ? pos : neg, 1);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(probe.x, probe.y, 9, 0, Math.PI * 2);
      ctx.stroke();

      // synapses : couleur = signe du poids, épaisseur = force, opacité = signal qui passe
      const { W } = scene.mlp;
      for (let l = 0; l < SIZES.length - 1; l++) {
        const nin = SIZES[l]!;
        const a = scene.acts[l]!;
        for (let k = 0; k < W[l]!.length; k++) {
          const i = k % nin;
          const o = Math.floor(k / nin);
          const wt = W[l]![k]!;
          const strength = Math.min(1, Math.abs(wt) / 2);
          ctx.globalAlpha = 0.04 + 0.4 * strength * (0.25 + 0.75 * Math.min(1, Math.abs(a[i]!)));
          ctx.strokeStyle = rgba(wt >= 0 ? pos : neg, 1);
          ctx.lineWidth = 0.5 + 1.6 * strength;
          ctx.beginPath();
          ctx.moveTo(nodes[l]![i]!.x, nodes[l]![i]!.y);
          ctx.lineTo(nodes[l + 1]![o]!.x, nodes[l + 1]![o]!.y);
          ctx.stroke();
        }
      }

      // impulsions
      for (const p of scene.pulses) {
        const A = nodes[p.l]![p.i]!;
        const B = nodes[p.l + 1]![p.o]!;
        ctx.globalAlpha = 0.95 * Math.sin(Math.PI * p.t);
        ctx.fillStyle = rgba(p.sign > 0 ? pos : neg, 1);
        ctx.beginPath();
        ctx.arc(A.x + (B.x - A.x) * p.t, A.y + (B.y - A.y) * p.t, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // neurones : taille et couleur = activation (sortie : probabilité de la classe bleue)
      const outL = SIZES.length - 1;
      for (let l = 0; l <= outL; l++)
        for (let j = 0; j < SIZES[l]!; j++) {
          const n = nodes[l]![j]!;
          const v = scene.acts[l]![j]!;
          const signed = l === outL ? 2 * v - 1 : Math.max(-1, Math.min(1, v));
          const mag = Math.abs(signed);
          ctx.globalAlpha = 0.18 + 0.6 * mag;
          ctx.fillStyle = rgba(signed >= 0 ? pos : neg, 1);
          ctx.beginPath();
          ctx.arc(n.x, n.y, (l === outL ? 7 : 4) + 4 * mag, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = colors.violet;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      ctx.globalAlpha = 1;
      if (frame % 15 === 0) updateHud();
      frame++;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      // Le réseau se met dans la marge gauche si elle est assez large, sinon derrière la fenêtre (verre dépoli).
      const margin = document.querySelector(".c-window")?.getBoundingClientRect().left ?? 0;
      nodes = layout(SIZES, w, h, networkBox(w, h, margin));
      const hud = hudRef.current?.parentElement;
      if (hud) {
        hud.style.maxWidth = `${Math.max(0, margin - 32)}px`;
        hud.hidden = margin < 240; // pas de place pour la légende : on la masque plutôt que la couper
      }
      frame = 0;
      draw(); // redimensionner efface le canvas
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        stepScene(scene, dt, pointer, Math.random);
        draw();
      }
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      pointer = toInput(e.clientX, e.clientY, w, h);
      if (reduced) {
        scene.probe = { ...pointer };
        settle(scene, Math.random, 0);
        draw();
      }
    };
    const onLeave = (e: PointerEvent) => {
      if (!e.relatedTarget || e.pointerType === "touch") pointer = null;
    };
    // Seuls les clics sur le fond lui-même (hors fenêtre) ajoutent un exemple.
    const onClick = (e: MouseEvent) => {
      if (e.target !== document.body && e.target !== document.documentElement) return;
      const p = toInput(e.clientX, e.clientY, w, h);
      poke(scene, p.x, p.y, Math.random);
      if (reduced) {
        moveDots(scene, Infinity);
        settle(scene, Math.random, 600);
      }
      frame = 0;
      draw();
      updateHud();
    };

    if (reduced) settle(scene, Math.random);
    resize();
    updateHud();
    if (!reduced) raf = requestAnimationFrame(loop);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerout", onLeave, { passive: true });
    document.addEventListener("click", onClick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerout", onLeave);
      document.removeEventListener("click", onClick);
    };
  }, [reduced, labels.hud, locale]);

  return (
    <div ref={wrap} className="neural-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} />
      <p className="neural-hud">
        <span ref={hudRef} />
        <span className="neural-hint">{labels.hint}</span>
      </p>
    </div>
  );
}
