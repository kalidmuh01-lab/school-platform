import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { BrandMark } from "@/components/Icon";
import { getDictionary, locales, type Locale } from "@/i18n";
import { LEGAL_DOCS, LEGAL_DRAFT, LEGAL_LAST_UPDATED, LEGAL_PATHS, LEGAL_VALUES, type LegalDoc } from "@/lib/legal";
import { legalLocale, type LegalSearchParams } from "./locale";
import { parseBlocks, parseInline } from "./markup";

/**
 * Public legal page (privacy policy, terms of service, affiliate terms). Holds no school data, so it
 * renders on every host. Own small layout: name + language switch, a reading column with a table
 * of contents, and links between the three documents at the bottom.
 */
export async function LegalPage({ doc, searchParams }: { doc: LegalDoc; searchParams: LegalSearchParams }) {
  const { locale, explicit } = await legalLocale(searchParams);
  const t = getDictionary(locale);
  const c = t.legal.common;
  const d = t.legal[doc];
  const query = explicit ? `?lang=${locale}` : "";
  const sections = Object.entries(d.sections);
  const updated = new Intl.DateTimeFormat(c.langCode, { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(`${LEGAL_LAST_UPDATED}T00:00:00Z`));

  return (
    <>
      <header lang={c.langCode} className="border-b border-rule bg-white print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-lg font-extrabold text-slate-900">
            <BrandMark className="size-8 shrink-0" />
            <span>{t.app.title}</span>
          </Link>
          <nav aria-label={c.language}>
            <ul className="flex gap-1">
              {locales.map((l) => <LanguageLink key={l} locale={l} current={l === locale} path={LEGAL_PATHS[doc]} />)}
            </ul>
          </nav>
        </div>
      </header>

      <main lang={c.langCode} className="mx-auto w-full max-w-2xl px-5 py-8 sm:py-12">
        <article className="flex flex-col gap-8">
          <header className="flex flex-col gap-3">
            {LEGAL_DRAFT && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-amber-900">
                <span className="rounded-full bg-amber-50 px-3 py-0.5 font-bold ring-1 ring-amber-300">{c.draft}</span>
                <span>{c.draftNote}</span>
              </p>
            )}
            <h1 className="text-slate-900">{d.title}</h1>
            <p className="text-sm text-slate-600">
              {c.lastUpdated}: <time dateTime={LEGAL_LAST_UPDATED}>{updated}</time>
            </p>
            <p className="text-lg leading-relaxed text-slate-700"><Inline text={d.summary} /></p>
          </header>

          <nav aria-labelledby="legal-contents" className="rounded-3xl border border-rule bg-white p-5 print:hidden">
            <h2 id="legal-contents" className="mb-3 text-base">{c.contents}</h2>
            <ol className="flex list-decimal flex-col gap-1.5 pl-6 marker:text-slate-500">
              {sections.map(([key, s]) => (
                <li key={key}><a href={`#${key}`} className="text-primary underline">{s.title}</a></li>
              ))}
            </ol>
          </nav>

          {sections.map(([key, s], i) => (
            <section key={key} id={key} aria-labelledby={`${key}-title`} className="flex scroll-mt-6 flex-col gap-3">
              <h2 id={`${key}-title`} className="text-slate-900">{i + 1}. {s.title}</h2>
              <Body text={s.body} />
            </section>
          ))}
        </article>
      </main>

      <footer lang={c.langCode} className="border-t border-rule print:hidden">
        <nav aria-label={c.documents} className="mx-auto max-w-3xl px-5 py-6">
          <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {LEGAL_DOCS.map((other) => (
              <li key={other}>
                <Link href={`${LEGAL_PATHS[other]}${query}`} aria-current={other === doc ? "page" : undefined}
                  className="inline-flex min-h-11 items-center text-slate-700 underline aria-[current=page]:font-bold aria-[current=page]:text-slate-900 aria-[current=page]:no-underline">
                  {t.legal[other].title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </footer>
    </>
  );
}

export async function legalMetadata(doc: LegalDoc, searchParams: LegalSearchParams): Promise<Metadata> {
  const t = getDictionary((await legalLocale(searchParams)).locale);
  return { title: `${t.legal[doc].title} | ${t.app.title}`, description: t.legal[doc].summary.replace(/\{\w+\}/g, (m) => LEGAL_VALUES[m.slice(1, -1)] ?? m) };
}

function LanguageLink({ locale, current, path }: { locale: Locale; current: boolean; path: string }) {
  const c = getDictionary(locale).legal.common;
  return (
    <li>
      <Link href={`${path}?lang=${locale}`} lang={c.langCode} hrefLang={c.langCode} aria-current={current ? "true" : undefined}
        className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 aria-[current=true]:bg-primary-tint aria-[current=true]:text-primary-dark">
        {c.langName}
      </Link>
    </li>
  );
}

function Body({ text }: { text: string }) {
  return parseBlocks(text).map((b, i) =>
    b.kind === "ul" ? (
      <ul key={i} className="flex list-disc flex-col gap-1.5 pl-6 leading-relaxed marker:text-slate-500">
        {b.items.map((item, j) => <li key={j}><Inline text={item} /></li>)}
      </ul>
    ) : (
      <p key={i} className="leading-relaxed text-slate-800">
        {b.lines.map((line, j) => <Fragment key={j}>{j > 0 && <br />}<Inline text={line} /></Fragment>)}
      </p>
    ),
  );
}

function Inline({ text }: { text: string }): ReactNode {
  return parseInline(text, LEGAL_VALUES).map((s, i) => {
    switch (s.kind) {
      case "strong": return <strong key={i} className="font-bold text-slate-900">{s.text}</strong>;
      case "email": return <a key={i} href={`mailto:${s.text}`} className="text-primary underline">{s.text}</a>;
      case "placeholder": return <mark key={i} lang="en" className="rounded bg-amber-50 px-1 text-amber-900 ring-1 ring-amber-300">{s.text}</mark>;
      default: return <Fragment key={i}>{s.text}</Fragment>;
    }
  });
}
