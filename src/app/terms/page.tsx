import { LegalPage, legalMetadata } from "@/components/legal/LegalDocument";
import type { LegalSearchParams } from "@/components/legal/locale";

/** Public on every host: holds no school data. */
export function generateMetadata({ searchParams }: { searchParams: LegalSearchParams }) {
  return legalMetadata("terms", searchParams);
}

export default function TermsPage({ searchParams }: { searchParams: LegalSearchParams }) {
  return <LegalPage doc="terms" searchParams={searchParams} />;
}
