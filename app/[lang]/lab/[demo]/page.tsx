import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { getDictionary } from "@/app/dictionaries";
import { ConsoleWindow } from "@/components/console/Window";
import { DemoHost } from "@/components/lab/DemoHost";
import { DEMOS, getDemo } from "@/demos/registry";
import { hasLocale, locales } from "@/lib/i18n";
import "@/components/lab/lab.css";
import { shareMetadata } from "../../og-card";

export function generateStaticParams() {
  return locales.flatMap((lang) => DEMOS.map((d) => ({ lang, demo: d.id })));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/lab/[demo]">): Promise<Metadata> {
  const { lang, demo } = await params;
  const meta = getDemo(demo);
  if (!hasLocale(lang) || !meta) return {};
  const title = `${meta.title[lang]} · Lab · Maxime KB`;
  return { title, description: meta.pitch[lang], ...shareMetadata(lang, title, meta.pitch[lang]) };
}

/**
 * Toutes les démos sont pré-générées (generateStaticParams). On lit `params` hors de <Suspense>
 * pour qu'une démo inconnue renvoie un vrai 404 (sous Suspense, le 200 partait avant notFound()).
 * D'où l'opt-out documenté de la validation « instant » pour cette route.
 */
export const instant = false;

export default async function DemoPage({ params }: PageProps<"/[lang]/lab/[demo]">) {
  const { lang, demo } = await params;
  const meta = getDemo(demo);
  if (!hasLocale(lang) || !meta) notFound();
  const t = await getDictionary(lang);
  const accent = { "--c": `var(--${meta.accent})` } as CSSProperties;

  return (
    <ConsoleWindow tab={`lab/${meta.id}`} command={`run ./lab/${meta.id} --lang ${lang}`}>
      <nav className="l-crumbs" aria-label="breadcrumb">
        <Link href={`/${lang}`}>{t.lab.back}</Link>
        <span>·</span>
        <Link href={`/${lang}/lab`}>{t.lab.all}</Link>
      </nav>
      <header style={accent}>
        <h1 className="l-title">{meta.title[lang]}</h1>
        <p className="l-pitch">{meta.pitch[lang]}</p>
      </header>
      <section className="l-stage" style={accent} data-testid="demo-stage">
        <DemoHost id={meta.id} lang={lang} loading={t.lab.loading} />
      </section>
      <div className="l-meta">
        <span>
          {t.lab.controls} · <b>{meta.controls[lang]}</b>
        </span>
        <span>
          {t.lab.origin} · <b>{meta.origin.project}</b> — {meta.origin.note[lang]}
        </span>
        {meta.origin.repo && (
          <span>
            {t.lab.repo} ·{" "}
            <a href={meta.origin.repo} target="_blank" rel="noopener noreferrer">
              {meta.origin.repo.replace("https://", "")} <span aria-hidden="true">↗</span>
              <span className="sr-only"> {t.contact.external}</span>
            </a>
          </span>
        )}
        {meta.tags.map((tag) => (
          <span key={tag} className="l-tag">
            {tag}
          </span>
        ))}
      </div>
    </ConsoleWindow>
  );
}
