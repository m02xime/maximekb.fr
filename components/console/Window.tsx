import type { ReactNode } from "react";
import "./console.css";

/** Fenêtre de terminal Console : onglets, ligne de commande, contenu. */
export function ConsoleWindow({ tab, command, children }: { tab: string; command: string; children: ReactNode }) {
  return (
    <div className="c-window">
      <div className="c-tabs" aria-hidden="true">
        <div className="c-tab on">&gt;_ maxime</div>
        <div className="c-tab">{tab}</div>
        <div className="sp" />
        <div className="ctl">— ▢ ✕</div>
      </div>
      <main className="c-screen">
        <div className="c-cmd">
          PS D:\maxime&gt; <b>{command}</b>
        </div>
        {children}
      </main>
    </div>
  );
}
