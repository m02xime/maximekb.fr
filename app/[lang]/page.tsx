import { notFound } from "next/navigation";
import { getDictionary } from "@/app/dictionaries";
import { hasLocale } from "@/lib/i18n";
import { categoryLabel, headline, mrText, personal, personalByCategory, personalPerYear, pro, sharedStack, YEARS } from "@/content/activity";
import { ConsoleWorkspace } from "@/components/console/ConsoleWorkspace";
import "@/components/console/console.css";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const nf = new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US");
  const perYear = personalPerYear();
  const cats = personalByCategory();
  const maxPro = Math.max(...YEARS.map((y) => pro.commits[y]));
  const maxPerso = Math.max(...YEARS.map((y) => perYear[y]));
  const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const tree = [
    { href: "#experience", c: "var(--blue)", k: t.tree.experience, hint: t.tree.experienceHint },
    { href: "#methode", c: "var(--coral)", k: t.tree.method, hint: t.tree.methodHint },
    { href: "#projets", c: "var(--violet)", k: t.tree.projects, hint: t.tree.projectsHint },
    { href: "#ia", c: "var(--violet)", k: t.tree.ai, hint: t.tree.aiHint },
    { href: "#lab", c: "var(--green)", k: t.tree.lab, hint: t.tree.labHint },
  ];

  return (
    <>
      <div className="c-window">
        <div className="c-tabs" aria-hidden="true">
          <div className="c-tab on">&gt;_ maxime</div>
          <div className="c-tab">projets.md</div>
          <div className="sp" />
          <div className="ctl">— ▢ ✕</div>
        </div>

        <main className="c-screen">
          <div className="c-cmd">
            PS D:\maxime&gt; <b>{t.shell.command}</b>
          </div>
          <div className="c-welcome">
            <i>✱</i> {t.shell.welcome}
          </div>

          <header className="c-head">
            <div>
              <h1 className="c-pixel" aria-label="Maxime KB">
                MAXIME
                <br />
                KB
              </h1>
              <p className="c-role">
                <b>{t.shell.role}</b> · {t.shell.pitch}
              </p>
            </div>
            <nav className="c-tree" aria-label={t.tree.title}>
              <h2>{t.tree.title}</h2>
              {tree.map((n) => (
                <a key={n.href} href={n.href} style={{ "--c": n.c } as React.CSSProperties}>
                  <span className="c-dot" />
                  <span className="k">{n.k}</span> · {n.hint}
                </a>
              ))}
            </nav>
          </header>

          <section className="c-cmp" aria-label={t.stats.caption}>
            <div className="top">
              <span>{t.stats.caption}</span>
              <b className="num">{t.stats.period}</b>
            </div>
            <div className="c-duo">
              <div className="c-side" style={{ "--c": "var(--blue)" } as React.CSSProperties}>
                <b>{t.stats.proTitle}</b>
                <span className="c-big num">{nf.format(headline.commits)}+</span>
                <span className="c-sub">{fill(t.stats.proLine, { mr: mrText[lang], repos: pro.repos })}</span>
              </div>
              <div className="c-side" style={{ "--c": "var(--violet)" } as React.CSSProperties}>
                <b>{t.stats.persoTitle}</b>
                <span className="c-big num">{personal.length}</span>
                <span className="c-sub">
                  {t.stats.projectsUnit} ·{" "}
                  {cats.map(([c, n], i) => (
                    <span key={c}>
                      {i > 0 && " · "}
                      {n} {categoryLabel[c][lang]}
                    </span>
                  ))}
                </span>
              </div>
            </div>
            <figure className="c-years" aria-label={t.stats.chartLabel}>
              {YEARS.map((y) => (
                <div key={y} className="c-year">
                  <div className="c-cols">
                    <span
                      className={`c-col${pro.commits[y] ? "" : " zero"}`}
                      style={{ "--h": `${(100 * pro.commits[y]) / maxPro}%`, "--c": "var(--blue)" } as React.CSSProperties}
                      title={`${nf.format(pro.commits[y])} ${t.stats.commitsUnit}`}
                    />
                    <span
                      className={`c-col${perYear[y] ? "" : " zero"}`}
                      style={{ "--h": `${(100 * perYear[y]) / maxPerso}%`, "--c": "var(--violet)" } as React.CSSProperties}
                      title={`${perYear[y]} ${t.stats.projectsUnit}`}
                    />
                  </div>
                  <span className="c-ylab num">{y}</span>
                  <span className="sr-only">
                    {nf.format(pro.commits[y])} {t.stats.commitsUnit}, {perYear[y]} {t.stats.projectsUnit}
                  </span>
                </div>
              ))}
            </figure>
            <div className="c-sub c-shared">
              {t.stats.shared} : <b>{sharedStack}</b>
            </div>
          </section>

          <ConsoleWorkspace lang={lang} t={t} />
        </main>
      </div>
      <p className="c-note">{t.prompt.demoNote}</p>
    </>
  );
}
