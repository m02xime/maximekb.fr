"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getDemo } from "@/demos/registry";
import { LINKS } from "@/content/contact";
import type { Dictionary } from "@/app/dictionaries";
import { ai, answerFor, demos, experience, faq, method, projects, timeline, type Accent } from "@/content/profile";
import { CHAT_LIMITS, type ChatTurn } from "@/lib/chat";
import { switchLocalePath, type Locale } from "@/lib/i18n";
import { THEMES, applyTheme } from "@/lib/themes";
import { useTheme } from "@/lib/useTheme";
import { CommandPalette, type PaletteItem } from "./CommandPalette";

type Row = { id: number; who: string; color: string; what: string; status: string; ok?: boolean };
const accentVar = (a: Accent) => `var(--${a})`;
const SPIN = "✱✲✳✴";
const MAX_ROWS = 7;

const REDUCED = "(prefers-reduced-motion: reduce)";
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ConsoleWorkspace({ lang, t }: { lang: Locale; t: Dictionary }) {
  const reduce = usePrefersReducedMotion();
  const pathname = usePathname() ?? `/${lang}`;
  const router = useRouter();
  const otherLang: Locale = lang === "fr" ? "en" : "fr";

  // Journal : rempli au fil de l'eau depuis la timeline.
  const nextId = useRef(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [demosReady, setDemosReady] = useState(0);
  const push = useCallback((row: Omit<Row, "id">) => {
    const id = nextId.current++;
    setRows((rs) => [...rs, { ...row, id }].slice(-MAX_ROWS));
    return id;
  }, []);
  const patch = useCallback((id: number, what: string) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, what } : r)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const [i, line] of timeline.entries()) {
        if (cancelled) return;
        push({ who: line.who, color: accentVar(line.accent), what: line.what[lang], status: line.status[lang], ok: line.ok });
        setDemosReady((n) => Math.max(n, i + 1));
        if (!reduce) await wait(900);
      }
      if (!cancelled) setDemosReady(demos.length);
    })();
    return () => {
      cancelled = true;
      setRows([]);
    };
  }, [lang, reduce, push]);

  // Chat CV (réponses d'exemple pour l'instant).
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState<string[]>([]);
  const [spin, setSpin] = useState(0);
  const [question, setQuestion] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!busy || reduce) return;
    const h = setInterval(() => setSpin((s) => s + 1), 120);
    return () => clearInterval(h);
  }, [busy, reduce]);

  const history = useRef<ChatTurn[]>([]);

  /** Réponse d'exemple tapée mot à mot (quand l'API n'est pas disponible). */
  const typeSample = async (q: string) => {
    const f = answerFor(q);
    const text = f.answer[lang];
    const id = push({ who: "maxime", color: "var(--violet)", what: reduce ? text : "", status: `${f.source[lang]} · ${t.prompt.sample}`, ok: true });
    if (!reduce) {
      const words = text.split(" ");
      for (let i = 1; i <= words.length; i++) {
        patch(id, words.slice(0, i).join(" "));
        await wait(38);
      }
    }
  };

  const ask = async (raw: string) => {
    const q = raw.trim().slice(0, CHAT_LIMITS.maxChars);
    if (busy || !q) return;
    setBusy(true);
    push({ who: t.prompt.you, color: "var(--ink)", what: q, status: t.prompt.question });
    const messages: ChatTurn[] = [...history.current, { role: "user", content: q }];
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lang, messages }),
      });
      if (res.status === 429) {
        push({ who: "maxime", color: "var(--violet)", what: t.prompt.rateLimited, status: "429" });
      } else if (!res.ok || !res.body) {
        await typeSample(q); // chat non configuré (503) ou erreur : réponse d'exemple
      } else {
        const id = push({ who: "maxime", color: "var(--violet)", what: "", status: t.prompt.source, ok: true });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let answer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          answer += decoder.decode(value, { stream: true });
          patch(id, answer);
        }
        answer += decoder.decode();
        patch(id, answer.trim() || t.prompt.error);
        if (answer.trim()) history.current = [...messages, { role: "assistant" as const, content: answer.trim() }].slice(-CHAT_LIMITS.maxTurns);
      }
    } catch {
      push({ who: "maxime", color: "var(--violet)", what: t.prompt.error, status: "—" });
    } finally {
      setBusy(false);
    }
  };

  // Surbrillance passagère d'un panneau (palette, liens).
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const h = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(h);
  }, [flash]);
  const live = (id: string) => flash === id;

  // Thème.
  const theme = useTheme();

  // Palette Ctrl+K.
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const goTo = (target: string) => {
    setPaletteOpen(false);
    if (target === "@cv") return router.push(`/${lang}/cv`);
    if (target === "@linkedin") return void window.open(LINKS.linkedin, "_blank", "noopener");
    const el = document.getElementById(target);
    if (!el) return;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    if (target === "q") inputRef.current?.focus();
    else setFlash(target);
  };

  const paletteItems: PaletteItem[] = [
    { label: `${t.graph.experienceTitle} · ${experience.company}`, hint: t.tree.experience, target: "experience" },
    { label: t.method.title, hint: t.tree.method, target: "methode" },
    { label: `${t.graph.projectsTitle} · ${projects.items.map((p) => p.name).join(", ")}`, hint: t.tree.projects, target: "projets" },
    { label: t.graph.aiTitle, hint: t.tree.ai, target: "ia" },
    { label: t.graph.demosTitle, hint: t.tree.lab, target: "lab" },
    { label: t.palette.ask, hint: "chat", target: "q" },
    { label: t.palette.contact, hint: "contact", target: "contact" },
    { label: "CV", hint: t.contact.cv, target: "@cv" },
    { label: "LinkedIn", hint: "linkedin", target: "@linkedin" },
  ];

  return (
    <>
      <section className="c-graph" aria-label={t.tree.title}>
        <div className="c-panel live" style={{ "--c": "var(--violet)" } as CSSProperties}>
          <div className="c-ph">
            <span className="c-ring" />
            {t.me.name} <span className="meta">· {t.me.status}</span>
          </div>
          <div style={{ marginTop: 2 }}>{t.me.command}</div>
          <div className="c-sub">{t.me.hint}</div>
          {faq.map((f) => (
            <div key={f.id}>
              <button
                type="button"
                className={`c-chk${asked.includes(f.id) ? " on" : ""}`}
                onClick={() => {
                  if (busy) return;
                  setAsked((a) => (a.includes(f.id) ? a : [...a, f.id]));
                  void ask(f.question[lang]);
                }}
              >
                › {f.question[lang]}
              </button>
            </div>
          ))}
          <div className="c-foot">
            <span>{t.me.questions}</span>
            <span className="num" data-testid="qcount">
              {asked.length} / {faq.length}
            </span>
          </div>
        </div>

        <div className="c-right">
          <div className="c-link">
            <span>{t.graph.consult}</span>
          </div>
          <article
            id="experience"
            className={`c-panel c-indent${live("experience") ? " live" : ""}`}
            style={{ "--c": "var(--blue)" } as CSSProperties}
          >
            <div className="c-ph">
              <span className="c-ring" />
              {t.graph.experienceTitle} · {experience.company} <span className="meta">· {experience.since} →</span>
            </div>
            <div className="c-sub c-center" style={{ marginTop: 6 }}>
              {experience.summary[lang]}
            </div>
          </article>
          <div className="c-vline c-indent" />
          <article id="projets" className={`c-task c-panel c-indent${live("projets") ? " live" : ""}`}>
            <b>
              ● {t.graph.projectsTitle} ×{projects.count}
            </b>
            <div className="c-sub">
              {projects.items.map((p, i) => (
                <span key={p.name}>
                  {i > 0 && " · "}
                  {p.name} <span className="meta">({p.what[lang]})</span>
                </span>
              ))}
            </div>
          </article>
          <div className="c-fork c-indent" />
          <div className="c-pair c-indent">
            <article
              id="ia"
              className={`c-panel${busy || live("ia") ? " live" : ""}`}
              style={{ "--c": "var(--blue)" } as CSSProperties}
            >
              <div className="c-ph">
                <span className="c-ring" />
                {t.graph.aiTitle}
              </div>
              <div style={{ marginTop: 4 }}>{ai.title[lang]}</div>
              <div className="c-sub">{ai.projects}</div>
              <div className="c-sub" style={{ marginTop: 12 }}>
                ○ {busy ? t.graph.searching : t.graph.idle}
              </div>
            </article>
            <article
              id="lab"
              className={`c-panel${live("lab") ? " live" : ""}`}
              style={{ "--c": "var(--green)" } as CSSProperties}
            >
              <div className="c-ph">
                <span className="c-ring" />
                <Link href={`/${lang}/lab`} className="c-plain">
                  {t.graph.demosTitle} ×{demos.length}
                </Link>
              </div>
              <div className="c-grid3">
                {demos.map((d, i) => {
                  const cls = i < demosReady ? "ok" : undefined;
                  return getDemo(d.id) ? (
                    <Link key={d.id} href={`/${lang}/lab/${d.id}`} className={cls}>
                      {d.label[lang]}
                    </Link>
                  ) : (
                    <span key={d.id} className={cls}>
                      {d.label[lang]}
                    </span>
                  );
                })}
              </div>
              <div className="c-sub" style={{ marginTop: 12 }}>
                {t.graph.demosHint}
              </div>
            </article>
          </div>
          <div className="c-fork up c-indent" />
          <nav
            id="contact"
            aria-label={t.contact.title}
            className={`c-ship c-panel c-indent${live("contact") ? " live" : ""}`}
            style={{ "--c": "var(--coral)" } as CSSProperties}
          >
            <span className="c-ship-k">{t.contact.title} ›</span>
            <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer" className="c-ship-a">
              <span className="c-ship-ic" aria-hidden="true">in</span>
              {t.contact.linkedin} <span aria-hidden="true">↗</span>
              <span className="sr-only">{t.contact.external}</span>
            </a>
            <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="c-ship-a">
              <span className="c-ship-ic" aria-hidden="true">{"</>"}</span>
              {t.contact.github} <span aria-hidden="true">↗</span>
              <span className="sr-only">{t.contact.external}</span>
            </a>
            <Link href={`/${lang}/cv`} className="c-ship-a">
              <span className="c-ship-ic" aria-hidden="true">≡</span>
              {t.contact.cv}
            </Link>
            <button type="button" className="c-ship-a" onClick={() => goTo("q")}>
              <span className="c-ship-ic" aria-hidden="true">&gt;_</span>
              {t.contact.chat}
            </button>
          </nav>
        </div>
      </section>

      <section id="methode" className={`c-method${live("methode") ? " live" : ""}`} aria-labelledby="methode-t">
        <h2 id="methode-t" className="c-method-h">
          <span>{t.method.title}</span>
          <span className="c-sub">{t.method.lead}</span>
        </h2>
        <ol className="c-steps">
          {method.map((m, i) => (
            <li key={m.id} style={{ "--c": `var(--${m.accent})` } as CSSProperties}>
              <span className="c-step-n num">0{i + 1}</span>
              <b className="c-step-v">{m.verb[lang]}.</b>
              <p>{m.how[lang]}</p>
              <p className="c-step-p">
                <span aria-hidden="true">✓ </span>
                <span className="sr-only">{t.method.proof} : </span>
                {m.proof[lang]}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="c-log" aria-live="polite" aria-label="log" data-testid="log">
        {rows.map((r) => (
          <div className="c-row" key={r.id}>
            <span className="who" style={{ "--c": r.color } as CSSProperties}>
              <span className="c-dot" />
              {r.who}
            </span>
            <span className="what">{r.what}</span>
            <span className={`st${r.ok ? " ok" : ""}`}>{r.status}</span>
          </div>
        ))}
      </section>

      <form
        className="c-prompt"
        onSubmit={(e) => {
          e.preventDefault();
          const q = question;
          setQuestion("");
          void ask(q);
        }}
      >
        <label htmlFor="q" aria-label={t.prompt.label}>
          &gt;
        </label>
        <input
          id="q"
          ref={inputRef}
          autoComplete="off"
          value={question}
          maxLength={CHAT_LIMITS.maxChars}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t.prompt.placeholder}
        />
        <kbd>{t.prompt.enter}</kbd>
      </form>

      <div className="c-status">
        <span>
          <span className="c-spin">{busy ? SPIN[spin % SPIN.length] : "✱"}</span> {busy ? t.prompt.reading : t.prompt.idle}
        </span>
        <span className="r">
          <span className="t">
            {t.status.theme}: {theme}
          </span>
          <span>·</span>
          <a href={switchLocalePath(pathname, otherLang)} hrefLang={otherLang} lang={otherLang} data-testid="lang-switch">
            {t.status.switchLang}
          </a>
          <span>·</span>
          <button type="button" onClick={() => setPaletteOpen(true)}>
            {t.status.palette}
          </button>
        </span>
      </div>

      <div className="c-themes" role="group" aria-label={t.themes.label}>
        {THEMES.map((th) => (
          <button
            key={th.id}
            type="button"
            aria-pressed={theme === th.id}
            disabled={!th.ready}
            onClick={() => applyTheme(th.id)}
          >
            {t.themes[th.id]}
            {th.ready ? "" : ` · ${t.status.soon}`}
          </button>
        ))}
      </div>

      <CommandPalette
        open={paletteOpen}
        items={paletteItems}
        placeholder={t.palette.placeholder}
        empty={t.palette.empty}
        label={t.palette.label}
        onClose={() => setPaletteOpen(false)}
        onPick={(item) => goTo(item.target)}
      />
    </>
  );
}
