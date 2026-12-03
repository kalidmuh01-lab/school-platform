import { BrandMark } from "@/components/Icon";
import type { Dictionary } from "@/i18n";

/** Start page on the platform's own domain (PLATFORM_ROOT_DOMAIN). Public: no school data here. */
export function PlatformLanding({ t }: { t: Dictionary }) {
  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden bg-primary-tint px-6 py-12 sm:px-12">
      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-6">
        <BrandMark className="size-16" />
        <p className="font-display text-2xl font-black text-primary-dark">{t.login.welcome}</p>
        <h1 className="hero-title font-display text-4xl font-black sm:text-6xl">{t.app.title}</h1>
        <p className="text-lg text-slate-700">{t.app.tagline}</p>
      </div>
    </main>
  );
}
