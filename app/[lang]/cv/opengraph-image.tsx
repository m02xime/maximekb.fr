import { hasLocale } from "@/lib/i18n";
import { contentType, ogAlt, renderOgCard, size } from "../og-card";

/**
 * Même carte que l'accueil : la page CV redéfinit openGraph/twitter (titre, type « profile »),
 * ce qui masque les images héritées du segment [lang]. On les redéclare donc ici.
 */
export async function generateImageMetadata({ params }: { params: Promise<{ lang: string }> | { lang: string } }) {
  const { lang } = await params;
  return [{ id: "card", alt: ogAlt[hasLocale(lang) ? lang : "fr"], size, contentType }];
}

export default async function Image({ params }: { params: Promise<{ lang: string }> }) {
  return renderOgCard(params);
}
