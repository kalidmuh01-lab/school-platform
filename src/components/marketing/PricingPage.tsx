import type { Dictionary } from "@/i18n";
import { PRICING, demoHref, fillPricing } from "./config";
import { Check, HeroEyebrow, SectionEyebrow } from "./parts";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

type Plan = {
  name: string;
  who: string;
  price: string;
  unit?: string;
  note: string;
  cta: string;
  items: string[];
  /** Shown crossed out under the items (what this plan does not include). */
  missing?: string;
  featured?: boolean;
};

/** A plain cross for "not included". Decorative: the text says it. */
function Cross() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
      <path d="M7 7l10 10M17 7 7 17" />
    </svg>
  );
}

function PlanCard({ plan, demo, featuredLabel }: { plan: Plan; demo: string; featuredLabel: string }) {
  const f = plan.featured === true;
  return (
    <li className={`relative flex flex-col gap-[18px] rounded-[28px] px-[26px] py-[34px] ${f ? "order-first bg-(--color-primary) text-white shadow-[0_24px_60px_rgb(0_0_0/0.25)] sm:order-none" : "border border-rule bg-white text-slate-900"}`}>
      {f && (
        <span className="absolute -top-[15px] left-1/2 -translate-x-1/2 rounded-full bg-gold px-3.5 py-1.5 text-[13px] font-extrabold whitespace-nowrap text-hero">{featuredLabel}</span>
      )}
      <div>
        <h2 className={`font-display text-2xl! font-black ${f ? "text-white" : "text-slate-900"}`}>{plan.name}</h2>
        <p className={`mt-1 text-[15px] xl:min-h-[4.25em] ${f ? "text-hero-fg" : "text-slate-700"}`}>{plan.who}</p>
      </div>
      <p className="flex flex-wrap items-baseline gap-2">
        <span className={`font-display leading-none font-black ${plan.unit ? "text-5xl" : "text-[40px]"}`}>{plan.price}</span>
        {plan.unit && <span className={`text-[15px] font-bold ${f ? "text-hero-fg" : "text-slate-700"}`}>{plan.unit}</span>}
      </p>
      {f ? (
        <p className="self-start rounded-full bg-gold-light px-3.5 py-1.5 text-sm font-extrabold text-hero">{plan.note}</p>
      ) : (
        <p className="text-sm font-bold text-primary">{plan.note}</p>
      )}
      <a href={demo} className={`rounded-full px-4 py-[15px] text-center text-base font-extrabold no-underline ${f ? "bg-gold text-hero hover:bg-gold-light" : "border-[1.5px] border-primary bg-transparent text-primary hover:bg-primary-tint"}`}>
        {plan.cta}
      </a>
      <ul className={`mt-1 flex flex-col gap-[11px] border-t pt-[18px] ${f ? "border-white/18" : "border-rule"}`}>
        {plan.items.map((item) => (
          <li key={item} className={`flex gap-2.5 text-[15px] ${f ? "text-hero-fg" : "text-slate-700"}`}>
            <Check className={f ? "text-gold" : "text-green-800"} />
            {item}
          </li>
        ))}
        {plan.missing && (
          <li className="flex gap-2.5 text-[15px] text-slate-600">
            <Cross />
            {plan.missing}
          </li>
        )}
      </ul>
    </li>
  );
}

/** Pricing page on the platform's own domain. Display only: there is no payment code. */
export function PricingPage({ t, rootDomain }: { t: Dictionary; rootDomain: string }) {
  const p = t.marketing.pricing;
  const demo = demoHref(rootDomain, t.marketing.whatsapp.demoMessage);
  const plans: Plan[] = [
    { name: p.freeName, who: fillPricing(p.freeWho), price: PRICING.free, unit: p.freeUnit, note: fillPricing(p.freeNote), cta: p.freeCta,
      items: [p.freeItem1, p.freeItem2, p.freeItem3, p.freeItem4, p.freeItem5], missing: p.freeMissing },
    { name: p.schoolName, who: p.schoolWho, price: PRICING.schoolPerStudentMonth, unit: p.perStudentMonth, note: fillPricing(p.schoolTrial), cta: fillPricing(p.schoolCta),
      items: [p.schoolItem1, p.schoolItem2, p.schoolItem3, p.schoolItem4], featured: true },
    { name: p.customName, who: p.customWho, price: p.talk, note: p.customNote, cta: p.customCta, items: [p.customItem1, p.customItem2, p.customItem3] },
    { name: p.enterpriseName, who: p.enterpriseWho, price: p.talk, note: p.enterpriseNote, cta: p.enterpriseCta, items: [p.enterpriseItem1, p.enterpriseItem2, p.enterpriseItem3] },
  ];
  const every = [p.every1, p.every2, p.every3, p.every4, p.every5, p.every6, p.every7, p.every8];
  const faq = [[p.q1, p.a1], [fillPricing(p.q2), p.a2], [p.q3, p.a3]] as const;

  return (
    <div className="relative bg-paper">
      <SiteHeader t={t} rootDomain={rootDomain} />
      <main>
        <div className="hero-glow pt-[72px] pb-[110px] lg:pt-[84px] lg:pb-[180px]">
          <section className="mx-auto flex w-full max-w-[75rem] flex-col gap-3.5 px-5 pt-9 sm:px-8 lg:items-center lg:gap-[18px] lg:pt-20 lg:text-center xl:px-0">
            <HeroEyebrow>{p.eyebrow}</HeroEyebrow>
            <h1 className="hero-title font-display max-w-[900px] text-4xl leading-[1.07] font-black tracking-[-0.02em] text-white lg:text-[60px] lg:leading-[1.05]">
              {p.titleStart} <span className="text-gold">{fillPricing(p.titleAccent)}</span>
            </h1>
            <p className="max-w-[760px] text-base leading-[1.55] text-hero-fg lg:text-xl lg:leading-[1.6]">
              <span className="lg:hidden">{fillPricing(p.subShort)}</span>
              <span className="hidden lg:inline">{fillPricing(p.sub)}</span>
            </p>
          </section>
        </div>

        <div className="mx-auto -mt-20 w-full max-w-[75rem] px-5 sm:px-8 lg:-mt-[140px] xl:px-0">
          <ul className="grid gap-[30px] sm:grid-cols-2 sm:gap-6 xl:grid-cols-4">
            {plans.map((plan) => (
              <PlanCard key={plan.name} plan={plan} demo={demo} featuredLabel={p.featured} />
            ))}
          </ul>
        </div>

        <section aria-labelledby="every-h" className="mx-auto flex w-full max-w-[75rem] flex-col gap-3.5 px-5 pt-11 sm:px-8 lg:flex-row lg:gap-20 lg:pt-24 xl:px-0">
          <div className="flex flex-col gap-3 lg:w-[380px] lg:shrink-0">
            <SectionEyebrow>{p.everyEyebrow}</SectionEyebrow>
            <h2 id="every-h" className="font-display text-[28px]! leading-[1.12] font-black text-slate-900 lg:text-[40px]! lg:leading-[1.1]">{p.everyTitle}</h2>
          </div>
          <ul className="mt-1.5 grid flex-1 content-center gap-3.5 sm:grid-cols-2 lg:mt-0 lg:gap-x-10 lg:gap-y-5">
            {every.map((item) => (
              <li key={item} className="flex items-start gap-3 text-base font-semibold text-slate-900 lg:text-[17px]">
                <Check />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="faq-h" className="mx-auto flex w-full max-w-[75rem] flex-col gap-6 px-5 py-11 sm:px-8 lg:py-24 xl:px-0">
          <h2 id="faq-h" className="font-display text-[28px]! font-black text-slate-900 lg:text-4xl!">{p.faqTitle}</h2>
          <ul className="grid gap-4 lg:grid-cols-3 lg:gap-5">
            {faq.map(([q, a]) => (
              <li key={q} className="rounded-[22px] border border-rule bg-white px-[26px] py-6">
                <h3 className="font-display text-[19px] font-black text-slate-900">{q}</h3>
                <p className="mt-2 text-base leading-[1.55] text-slate-700">{a}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter t={t} />
    </div>
  );
}
