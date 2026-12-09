import Link from "next/link";
import type { Dictionary } from "@/i18n";
import { LEGAL_PATHS, type LegalDoc } from "@/lib/legal";

/** Small links to the legal pages, for the site footer and the sign-in pages. */
export function LegalLinks({ t, docs = ["privacy", "terms", "affiliate"], className = "" }: {
  t: Dictionary;
  docs?: LegalDoc[];
  className?: string;
}) {
  return (
    <nav aria-label={t.legal.common.documents} className={className}>
      <ul className="flex flex-wrap gap-x-5 text-sm text-slate-600">
        {docs.map((d) => (
          <li key={d}>
            <Link href={LEGAL_PATHS[d]} className="inline-flex min-h-11 items-center underline-offset-2 hover:text-primary hover:underline">{t.legal[d].title}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
