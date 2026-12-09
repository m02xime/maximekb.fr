import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { getDictionary } from "@/app/dictionaries";
import { ConsoleWindow } from "@/components/console/Window";
import { DEMOS } from "@/demos/registry";
import { hasLocale } from "@/lib/i18n";
import "@/components/lab/lab.css";
import { shareMetadata } from "../og-card";

export async function generateMetadata({ params }: PageProps<"/[lang]/lab">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  const title = `Lab · ${t.meta.title}`;
  return { title, description: t.lab.intro, ...shareMetadata(lang, title, t.lab.intro) };
}

export default async function LabPage({ params }: PageProps<"/[lang]/lab">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <ConsoleWindow tab="lab/" command={`ls ./lab --lang ${lang}`}>
      <nav className="l-crumbs" aria-label="breadcrumb">
        <Link href={`/${lang}`}>{t.lab.back}</Link>
      </nav>
      <h1 className="l-title">LAB</h1>
      <p className="l-pitch">{t.lab.intro}</p>
      <div className="l-grid">
        {DEMOS.map((d) => (
          <Link key={d.id} href={`/${lang}/lab/${d.id}`} className="l-card" style={{ "--c": `var(--${d.accent})` } as CSSProperties}>
            <span className="h">● {d.title[lang]}</span>
            <span>{d.pitch[lang]}</span>
            <span className="p">
              {t.lab.origin} · {d.origin.project}
            </span>
          </Link>
        ))}
      </div>
    </ConsoleWindow>
  );
}
