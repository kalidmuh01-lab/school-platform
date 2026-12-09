import { Icon, type IconName } from "@/components/Icon";
import { demoHref } from "@/components/marketing/config";
import { Check, HeroEyebrow, SectionEyebrow, ghostButton, goldButton } from "@/components/marketing/parts";
import { AttendanceCard, ParentPhoneLarge, ProductPreview } from "@/components/marketing/ProductPreview";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { SiteHeader } from "@/components/marketing/SiteHeader";
import type { Dictionary } from "@/i18n";
import { rootDomain } from "@/lib/env";

/** Start page on the platform's own domain (PLATFORM_ROOT_DOMAIN). Public: no school data here. */
export function PlatformLanding({ t }: { t: Dictionary }) {
  const root = rootDomain();
  const m = t.marketing;
  const demo = demoHref(root, m.whatsapp.demoMessage);
  const f = m.facts;
  const facts = [
    { value: f.tapValue, text: f.tapText },
    { value: f.levelsValue, valueShort: f.levelsValueShort, text: f.levelsText, textShort: f.levelsTextShort },
    { value: f.pdfValue, text: f.pdfText },
    { value: f.phoneValue, text: f.phoneText },
  ];
  const pa = m.parents;
  const parentPoints: { icon: IconName; text: string }[] = [
    { icon: "attendance", text: pa.point1 },
    { icon: "grades", text: pa.point2 },
    { icon: "reportCards", text: pa.point3 },
    { icon: "classes", text: pa.point4 },
  ];
  const r = m.roles;
  const roles: { icon: IconName; title: string; text: string; items: string[] }[] = [
    { icon: "school", title: r.leadersTitle, text: r.leadersText, items: [r.leaders1, r.leaders2, r.leaders3] },
    { icon: "attendance", title: r.teachersTitle, text: r.teachersText, items: [r.teachers1, r.teachers2, r.teachers3] },
    { icon: "students", title: r.parentsTitle, text: r.parentsText, items: [r.parents1, r.parents2, r.parents3] },
  ];

  return (
    <div className="relative bg-paper">
      <SiteHeader t={t} rootDomain={root} />
      <main>
        <div className="hero-glow pt-[72px] lg:pt-[84px]">
          {/* The page title is the platform's name; the slogan below is the visible headline. */}
          <h1 className="hero-title sr-only">{t.app.title}</h1>
          <section aria-labelledby="hero-h" className="mx-auto flex w-full max-w-[75rem] flex-col gap-10 px-5 pt-9 pb-7 sm:px-8 lg:flex-row lg:items-center lg:pt-[72px] lg:pb-14 xl:px-0">
            <div className="flex flex-col gap-[18px] lg:max-w-[600px] lg:flex-1 lg:gap-[26px]">
              <HeroEyebrow>{m.hero.eyebrow}</HeroEyebrow>
              <h2 id="hero-h" className="font-display text-[38px]! leading-[1.07] font-black tracking-[-0.02em] text-white lg:text-[58px]! lg:leading-[1.06]">
                {m.hero.titleStart} <span className="text-gold">{m.hero.titleAccent}</span>
              </h2>
              <p className="text-[17px] leading-[1.55] text-hero-fg lg:text-xl lg:leading-[1.6]">{m.hero.sub}</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:gap-3.5">
                <a href={demo} className={goldButton}>{m.nav.bookDemo}</a>
                <a href="#features" className={ghostButton}>{m.hero.howItWorks} <span aria-hidden="true">→</span></a>
              </div>
              <p className="text-[15px] text-hero-fg lg:text-hero-muted">
                {m.hero.already}{" "}
                <a href="/login" className="font-bold text-white underline">{m.hero.yourSchool}.{root}</a>
              </p>
            </div>
            <div aria-hidden="true" className="hero-art flex justify-center lg:flex-1 lg:justify-end">
              <AttendanceCard p={m.preview} rows={5} className="w-full max-w-[350px] xl:hidden" />
              <div className="hidden xl:block">
                <ProductPreview p={m.preview} />
              </div>
            </div>
          </section>
          <div className="mx-auto w-full max-w-[75rem] px-5 pb-11 sm:px-8 lg:pb-16 xl:px-0">
            <ul className="grid grid-cols-2 gap-2.5 lg:flex lg:gap-0 lg:border-t lg:border-white/14 lg:pt-[34px]">
              {facts.map((x, i) => (
                <li key={i} className="rounded-[18px] bg-white/6 px-4 py-3.5 lg:flex-1 lg:rounded-none lg:border-l lg:border-white/14 lg:bg-transparent lg:py-0 lg:pl-7 lg:first:border-l-0 lg:first:pl-0">
                  <p className="font-display text-[22px] leading-[1.1] font-black whitespace-nowrap text-gold lg:text-[30px] xl:text-[34px]">
                    {x.valueShort ? <><span className="lg:hidden">{x.valueShort}</span><span className="hidden lg:inline">{x.value}</span></> : x.value}
                  </p>
                  <p className="mt-1 text-[13px] text-hero-fg lg:mt-1.5 lg:text-base">
                    {x.textShort ? <><span className="lg:hidden">{x.textShort}</span><span className="hidden lg:inline">{x.text}</span></> : x.text}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

      <section id="features" aria-labelledby="roles-h" className="mx-auto flex w-full max-w-[75rem] scroll-mt-4 flex-col gap-[18px] px-5 py-11 sm:px-8 lg:gap-10 lg:py-24 xl:px-0">
        <div className="flex max-w-[760px] flex-col gap-3">
          <SectionEyebrow>{r.eyebrow}</SectionEyebrow>
          <h2 id="roles-h" className="font-display text-[30px]! leading-[1.12] font-black text-slate-900 lg:text-[44px]! lg:leading-[1.1]">{r.title}</h2>
        </div>
        <ul className="grid gap-3.5 lg:grid-cols-3 lg:gap-6">
          {roles.map((role) => (
            <li key={role.title} className="reveal flex flex-col gap-3.5 rounded-[28px] border border-rule bg-white p-[30px]">
              <span className="flex size-[52px] items-center justify-center rounded-2xl bg-primary-tint text-primary">
                <Icon name={role.icon} className="size-[26px]" />
              </span>
              <h3 className="font-display text-2xl font-black text-slate-900">{role.title}</h3>
              <p className="text-base leading-[1.55] text-slate-700">{role.text}</p>
              <ul className="mt-1.5 flex flex-col gap-2.5">
                {role.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[15px] text-slate-700">
                    <Check />
                    {item}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section id="parents" aria-labelledby="parents-h" className="mx-auto flex w-full max-w-[75rem] scroll-mt-4 flex-col gap-10 px-5 pb-11 sm:px-8 lg:flex-row-reverse lg:items-center lg:gap-20 lg:pb-24 xl:px-0">
        <div className="flex flex-col gap-4 lg:flex-1">
          <SectionEyebrow>{pa.eyebrow}</SectionEyebrow>
          <h2 id="parents-h" className="font-display text-[30px]! leading-[1.12] font-black text-slate-900 lg:text-[44px]! lg:leading-[1.1]">{pa.title}</h2>
          <p className="text-base leading-[1.6] text-slate-700 lg:text-lg">{pa.intro}</p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {parentPoints.map((pt) => (
              <li key={pt.text} className="reveal flex items-start gap-3 rounded-[20px] border border-rule bg-white p-4 text-base font-semibold text-slate-900">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary">
                  <Icon name={pt.icon} className="size-5" />
                </span>
                {pt.text}
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden="true" className="reveal flex justify-center lg:w-[420px] lg:shrink-0">
          <ParentPhoneLarge p={m.preview} />
        </div>
      </section>

      <div className="mx-auto w-full max-w-[75rem] px-5 pb-11 sm:px-8 lg:pb-24 xl:px-0">
        <section id="madrasas" aria-labelledby="band-h" className="reveal flex scroll-mt-4 flex-col gap-6 rounded-[28px] bg-(--color-primary) px-6 py-9 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:rounded-[32px] lg:px-16 lg:py-14">
          <div className="flex max-w-[720px] flex-col gap-3">
            <h2 id="band-h" className="font-display text-[28px]! leading-[1.1] font-black text-white lg:text-[38px]!">
              {m.band.titleStart} <span className="text-gold">{m.band.titleAccent}</span>.
            </h2>
            <p className="text-base leading-[1.6] text-hero-fg lg:text-lg">{m.band.sub}</p>
          </div>
          <a href={demo} className={`${goldButton} whitespace-nowrap`}>{m.nav.bookDemo}</a>
        </section>
      </div>
      </main>

      <SiteFooter t={t} />
    </div>
  );
}
