import { LegalPage, legalMetadata } from "@/components/legal/LegalDocument";
import type { LegalSearchParams } from "@/components/legal/locale";

/** Public on every host: holds no school data. */
export function generateMetadata({ searchParams }: { searchParams: LegalSearchParams }) {
  return legalMetadata("affiliate", searchParams);
}

export default function AffiliateTermsPage({ searchParams }: { searchParams: LegalSearchParams }) {
  return <LegalPage doc="affiliate" searchParams={searchParams} />;
}
