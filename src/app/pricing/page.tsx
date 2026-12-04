import { notFound } from "next/navigation";
import { PricingPage } from "@/components/marketing/PricingPage";
import { getDictionary } from "@/i18n";
import { rootDomain } from "@/lib/env";
import { tenantLocale } from "@/lib/tenant";
import { getTenant } from "@/lib/tenant-server";

/** Public pricing, only on the platform's own domain. School, admin and unknown hosts get 404. */
export default async function Pricing() {
  const tenant = await getTenant();
  if (tenant.kind !== "root") notFound();
  return <PricingPage t={getDictionary(tenantLocale(tenant))} rootDomain={rootDomain()} />;
}
