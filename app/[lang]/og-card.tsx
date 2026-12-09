import { ImageResponse } from "next/og";
import { cv } from "@/content/cv";
import { hasLocale, type Locale } from "@/lib/i18n";

/**
 * Image de partage (Open Graph / Twitter) 1200×630, style Console.
 * Satori ne lit pas les variables CSS : les couleurs ci-dessous recopient les tokens
 * du thème Console de app/globals.css ([data-theme="console"]). Les garder synchronisées.
 */
const C = {
  bg: "#08080a",
  window: "#0f0f12",
  panel: "#131317",
  line: "#2a2a31",
  ink: "#eceae6",
  muted: "#9a9aa5",
  coral: "#e07a5f",
  coralDeep: "#7a3424",
  violet: "#a98bf5",
  blue: "#5b9bea",
  green: "#4cc38a",
};

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export const ogAlt: Record<Locale, string> = {
  fr: "Maxime KB — Développeur full-stack · produit + IA — maximekb.fr",
  en: "Maxime KB — Full-stack developer · product + AI — maximekb.fr",
};

const TEXT: Record<Locale, { cmd: string; tags: string }> = {
  fr: { cmd: 'portfolio --role "full-stack produit + IA" --lang fr', tags: "serveurs MCP · agents · Laravel · TypeScript" },
  en: { cmd: 'portfolio --role "full-stack product + AI" --lang en', tags: "MCP servers · agents · Laravel · TypeScript" },
};

/** Police pixel 5×7, seulement les lettres du titre (même esprit que Silkscreen sur le site). */
const GLYPHS: Record<string, string[]> = {
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
};
const CELL = 12;

/** Un calque de pixels d'une couleur ; `offset` décale le calque (ombre portée du titre). */
function PixelLayer({ word, color, offset = 0 }: { word: string; color: string; offset?: number }) {
  return (
    <div style={{ display: "flex", gap: CELL, position: offset ? "absolute" : "relative", left: offset, top: offset }}>
      {[...word].map((ch, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column" }}>
          {GLYPHS[ch]!.map((row, r) => (
            <div key={r} style={{ display: "flex" }}>
              {[...row].map((bit, c) => (
                <div key={c} style={{ width: CELL, height: CELL, background: bit === "1" ? color : "transparent" }} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Titre pixel avec ombre corail foncé, comme --title-shadow sur le site.
 * Deux calques plutôt que boxShadow : Satori met ~3 s à rendre 300 ombres, ~70 ms sans.
 */
function PixelWord({ word }: { word: string }) {
  return (
    <div style={{ display: "flex", position: "relative" }}>
      <PixelLayer word={word} color={C.coralDeep} offset={3} />
      <PixelLayer word={word} color={C.coral} />
    </div>
  );
}

/**
 * Métadonnées de partage d'une page qui redéfinit son titre : une page qui déclare son propre
 * `openGraph` perd les images héritées du segment [lang], on les redonne donc explicitement.
 */
export function shareMetadata(lang: Locale, title: string, description: string) {
  const image = { width: size.width, height: size.height, alt: ogAlt[lang] };
  return {
    openGraph: { title, description, siteName: "maximekb.fr", images: [{ url: `/${lang}/opengraph-image/card`, ...image }] },
    twitter: { card: "summary_large_image" as const, title, description, images: [{ url: `/${lang}/twitter-image/card`, ...image }] },
  };
}

export async function renderOgCard(params: Promise<{ lang: string }>) {
  const { lang: raw } = await params;
  const lang: Locale = hasLocale(raw) ? raw : "fr";
  const t = TEXT[lang];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: C.bg, padding: 36 }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            background: C.window,
            border: `2px solid ${C.line}`,
            borderRadius: 14,
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", height: 52, background: C.panel, borderBottom: `2px solid ${C.line}`, padding: "0 22px", fontSize: 22, color: C.muted }}>
            <div style={{ display: "flex", color: C.ink, padding: "6px 16px", border: `2px solid ${C.line}`, borderRadius: 8 }}>&gt;_ maxime</div>
            <div style={{ display: "flex", marginLeft: 18 }}>cv.md</div>
            <div style={{ display: "flex", marginLeft: "auto", gap: 10 }}>
              {[C.coral, C.violet, C.green].map((c) => (
                <div key={c} style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: c }} />
              ))}
            </div>
          </div>

          <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "30px 52px 34px" }}>
            <div style={{ display: "flex", fontSize: 24, color: C.muted }}>
              PS D:\maxime&gt;&nbsp;<span style={{ color: C.ink }}>{t.cmd}</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: CELL * 2, marginTop: 40 }}>
              <PixelWord word="MAXIME" />
              <PixelWord word="KB" />
            </div>

            <div style={{ display: "flex", marginTop: 38, fontSize: 40, color: C.ink, fontWeight: 600 }}>{cv.title[lang]}</div>
            <div style={{ display: "flex", marginTop: 10, fontSize: 26, color: C.violet }}>{t.tags}</div>

            <div style={{ display: "flex", alignItems: "center", marginTop: "auto", fontSize: 26 }}>
              <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: C.green, marginRight: 14 }} />
              <span style={{ color: C.blue }}>maximekb.fr</span>
              <span style={{ color: C.muted, marginLeft: "auto" }}>{cv.location[lang]}</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
