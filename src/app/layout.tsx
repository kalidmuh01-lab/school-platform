import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AppNav } from "@/components/AppNav";
import { FormMessages } from "@/components/FormMessages";
import { NavProgress } from "@/components/NavProgress";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";
import "@fontsource-variable/nunito";
import "@fontsource-variable/nunito-sans";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant();
  const t = getDictionary(tenantLocale(tenant));
  return { title: tenant.kind === "school" ? tenant.name : t.app.title };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = tenantLocale(await getTenant());
  return (
    <html lang={lang}>
      <body className="min-h-dvh font-sans text-slate-900 antialiased">
        <Suspense fallback={null}><NavProgress label={getDictionary(lang).app.loading} /></Suspense>
        <AppNav />
        {children}
        <FormMessages en={getDictionary("en").formErrors} so={getDictionary("so").formErrors} />
      </body>
    </html>
  );
}
