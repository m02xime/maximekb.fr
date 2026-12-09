"use client";

import type { ReactNode } from "react";

/** Barre de commandes commune sous le canvas : boutons et compteurs au style Console. */
export function DemoToolbar({ children }: { children: ReactNode }) {
  return <div className="d-toolbar">{children}</div>;
}

export function DemoButton(props: { onClick: () => void; pressed?: boolean; children: ReactNode; label?: string }) {
  return (
    <button type="button" className="d-btn" aria-pressed={props.pressed} aria-label={props.label} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

export function DemoStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <span className="d-stat">
      <span className="k">{label}</span> <b className="num">{value}</b>
    </span>
  );
}
