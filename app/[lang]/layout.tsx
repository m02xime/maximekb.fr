import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Instrument_Serif, Inter, JetBrains_Mono, Silkscreen, Space_Grotesk } from "next/font/google";
import { getDictionary } from "@/app/dictionaries";
import { hasLocale, locales } from "@/lib/i18n";
import { THEMES, THEME_STORAGE_KEY } from "@/lib/themes";
import { NeuralBackdrop } from "@/components/themes/NeuralBackdrop";
import "../globals.css";

const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", weight: ["400", "500", "700"] });
const silkscreen = Silkscreen({ subsets: ["latin"], variable: "--font-silkscreen", weight: ["400", "700"] });
// Polices des thèmes Neural et Lab : pas de préchargement, elles ne se téléchargent que si le thème les utilise.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter-face", preload: false });
const serif = Instrument_Serif({ subsets: ["latin"], variable: "--font-serif-face", weight: "400", style: ["normal", "italic"], preload: false });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk-face", weight: ["500", "600"], preload: false });

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const dict = await getDictionary(lang);
  return {
    metadataBase: new URL("https://www.maximekb.fr"),
    title: dict.meta.title,
    description: dict.meta.description,
    alternates: { languages: { fr: "/fr", en: "/en" } },
    // Images : app/[lang]/opengraph-image.tsx et twitter-image.tsx (ajoutées automatiquement par Next).
    openGraph: {
      type: "website",
      siteName: "maximekb.fr",
      locale: lang === "fr" ? "fr_FR" : "en_US",
      title: dict.meta.title,
      description: dict.meta.description,
    },
    twitter: { card: "summary_large_image", title: dict.meta.title, description: dict.meta.description },
  };
}

/** Applique le thème mémorisé avant le premier affichage (pas de flash). */
const themeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(${JSON.stringify(
  THEMES.filter((t) => t.ready).map((t) => t.id),
)}.indexOf(t)>-1)document.documentElement.dataset.theme=t}catch(e){}`;

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <html lang={lang} data-theme="console" className={`${jetbrains.variable} ${silkscreen.variable} ${inter.variable} ${serif.variable} ${grotesk.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <NeuralBackdrop labels={dict.neural} locale={lang} />
        {children}
      </body>
    </html>
  );
}
