import { notFound } from "next/navigation";
import { PlatformLanding } from "@/components/PlatformLanding";
import { SchoolWelcome } from "@/components/SchoolWelcome";
import { getDictionary } from "@/i18n";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

export default async function HomePage() {
  const tenant = await getTenant();
  if (tenant.kind === "unknown") notFound();
  const t = getDictionary(tenantLocale(tenant));
  if (tenant.kind === "root") return <PlatformLanding t={t} />;
  return <SchoolWelcome t={t} title={tenant.kind === "school" ? tenant.name : t.login.platformAdmin} admin={tenant.kind === "admin"} />;
}
