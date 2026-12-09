"use client";

/** Ouvre la boîte d'impression du navigateur (« Enregistrer en PDF » y est proposé). */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className="cv-print" onClick={() => window.print()}>
      {label}
    </button>
  );
}
