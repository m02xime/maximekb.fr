import { hasLocale } from "@/lib/i18n";
import { contentType, ogAlt, renderOgCard, size } from "./og-card";

/** Image Twitter / X (summary_large_image) 1200×630, même carte que l'Open Graph, une par langue (texte et alt traduits). */
export async function generateImageMetadata({ params }: { params: Promise<{ lang: string }> | { lang: string } }) {
  const { lang } = await params;
  return [{ id: "card", alt: ogAlt[hasLocale(lang) ? lang : "fr"], size, contentType }];
}

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  return renderOgCard(params);
}
