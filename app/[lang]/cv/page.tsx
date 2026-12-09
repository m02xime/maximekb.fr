import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary } from "@/app/dictionaries";
import { ConsoleWindow } from "@/components/console/Window";
import { PrintButton } from "@/components/cv/PrintButton";
import { LINKS } from "@/content/contact";
import { cv } from "@/content/cv";
import { method } from "@/content/profile";
import { hasLocale } from "@/lib/i18n";
import "@/components/cv/cv.css";

export async function generateMetadata({ params }: PageProps<"/[lang]/cv">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  const og = { title: t.cv.metaTitle, description: cv.summary[lang] };
  return {
    ...og,
    alternates: { canonical: `/${lang}/cv`, languages: { fr: "/fr/cv", en: "/en/cv" } },
    openGraph: { ...og, type: "profile", siteName: "maximekb.fr", url: `/${lang}/cv` },
    twitter: { ...og, card: "summary_large_image" },
  };
}

export default async function CvPage({ params }: PageProps<"/[lang]/cv">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <ConsoleWindow tab={t.cv.tab} command={t.cv.command}>
      <nav className="cv-top" aria-label="breadcrumb">
        <Link href={`/${lang}`}>{t.cv.back}</Link>
        <PrintButton label={t.cv.print} />
      </nav>

      <article className="cv" lang={lang}>
        <header className="cv-head">
          <h1 className="cv-name">{cv.name}</h1>
          <p className="cv-title">{cv.title[lang]}</p>
          <p className="cv-links">
            <span>{cv.location[lang]}</span>
            <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">
              linkedin.com/in/maxime-kock-bouabid
            </a>
            <a href={LINKS.github} target="_blank" rel="noopener noreferrer">
              github.com/m02xime
            </a>
            <a href="https://www.maximekb.fr">maximekb.fr</a>
          </p>
        </header>

        <section className="cv-sec" aria-labelledby="cv-summary">
          <h2 id="cv-summary"># {t.cv.summary}</h2>
          <p>{cv.summary[lang]}</p>
        </section>

        <section className="cv-sec" aria-labelledby="cv-exp">
          <h2 id="cv-exp"># {t.cv.experience}</h2>
          {cv.experience.map((e) => (
            <div key={e.org} className="cv-item">
              <div className="cv-row">
                <h3>
                  {e.role[lang]} · <b>{e.org}</b>
                </h3>
                <span className="cv-period">{e.period[lang]}</span>
              </div>
              <p className="cv-note">{e.orgNote[lang]}</p>
              <ul>
                {e.points.map((p) => (
                  <li key={p.fr}>{p[lang]}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="cv-sec" aria-labelledby="cv-edu">
          <h2 id="cv-edu"># {t.cv.education}</h2>
          {cv.education.map((e) => (
            <div key={e.school + e.period} className="cv-item">
              <div className="cv-row">
                <h3>
                  {e.degree[lang]} · <b>{e.school}</b>
                </h3>
                <span className="cv-period">{e.period}</span>
              </div>
              <p className="cv-note">{e.note[lang]}</p>
            </div>
          ))}
        </section>

        <section className="cv-sec" aria-labelledby="cv-method">
          <h2 id="cv-method"># {t.method.title}</h2>
          <ul>
            {method.map((m) => (
              <li key={m.id}>
                <b>{m.verb[lang]}.</b> {m.how[lang]} <span className="cv-note">({m.proof[lang]})</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="cv-sec" aria-labelledby="cv-proj">
          <h2 id="cv-proj"># {t.cv.projects}</h2>
          <ul className="cv-proj">
            {cv.projects.map((p) => (
              <li key={p.name}>
                <b>{p.name}</b> — {p.what[lang]}
                {"url" in p && p.url && (
                  <>
                    {" "}
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="cv-note">
                      {p.url.replace("https://", "")}
                      <span className="sr-only"> {t.contact.external}</span>
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="cv-sec" aria-labelledby="cv-skills">
          <h2 id="cv-skills"># {t.cv.skills}</h2>
          <dl className="cv-skills">
            {cv.skills.map((s) => (
              <div key={s.k.fr}>
                <dt>{s.k[lang]}</dt>
                <dd>{s.v[lang]}</dd>
              </div>
            ))}
          </dl>
        </section>

      </article>
    </ConsoleWindow>
  );
}
