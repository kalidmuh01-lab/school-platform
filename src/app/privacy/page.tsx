import { LegalPage, legalMetadata } from "@/components/legal/LegalDocument";
import type { LegalSearchParams } from "@/components/legal/locale";

/** Public on every host: holds no school data. */
export function generateMetadata({ searchParams }: { searchParams: LegalSearchParams }) {
  return legalMetadata("privacy", searchParams);
}

export default function PrivacyPage({ searchParams }: { searchParams: LegalSearchParams }) {
  return <LegalPage doc="privacy" searchParams={searchParams} />;
}
