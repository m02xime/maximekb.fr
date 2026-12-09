"use client";

import { useState } from "react";

export type PaletteItem = { label: string; hint: string; target: string };

export function filterItems(items: PaletteItem[], query: string): PaletteItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) => it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q));
}

type Props = {
  open: boolean;
  items: PaletteItem[];
  placeholder: string;
  empty: string;
  label: string;
  onClose: () => void;
  onPick: (item: PaletteItem) => void;
};

/** Monté uniquement quand la palette est ouverte : son état repart de zéro à chaque ouverture. */
export function CommandPalette({ open, ...rest }: Props) {
  return open ? <PaletteDialog {...rest} /> : null;
}

function PaletteDialog({ items, placeholder, empty, label, onClose, onPick }: Omit<Props, "open">) {
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const shown = filterItems(items, query);

  return (
    <div className="c-pal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="box" role="dialog" aria-modal="true" aria-label={label}>
        <input
          id="palette-q"
          autoFocus
          autoComplete="off"
          value={query}
          placeholder={placeholder}
          aria-label={label}
          onChange={(e) => {
            setQuery(e.target.value);
            setSel(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            else if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, shown.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === "Enter" && shown[sel]) {
              e.preventDefault();
              onPick(shown[sel]);
            }
          }}
        />
        <ul role="listbox">
          {shown.length ? (
            shown.map((it, i) => (
              <li key={it.target + it.label}>
                <button type="button" role="option" aria-selected={i === sel} onClick={() => onPick(it)}>
                  › {it.label}
                  <span className="h">{it.hint}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="c-sub" style={{ padding: "8px 10px" }}>
              {empty}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
