/**
 * Facts used in the privacy policy, terms of service and affiliate terms (/privacy, /terms,
 * /affiliate-terms). The texts live in the translation files under "legal" and refer to these
 * values as {tokens}. Every value in [BRACKETS] is a placeholder the owner must fill in before
 * real schools use the platform; the pages highlight them.
 *
 * Keep LEGAL_DRAFT true until a lawyer has reviewed the texts (Swedish law and GDPR; local rules where schools are) and a
 * native Somali speaker has checked the Somali version. While it is true, every page shows a
 * "Draft" badge.
 */
export const LEGAL_DRAFT = true;

/** Date shown as "Last updated" (YYYY-MM-DD). Change it whenever a text changes. */
export const LEGAL_LAST_UPDATED = "2026-12-04";

export const LEGAL_DOCS = ["privacy", "terms", "affiliate"] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];

export const LEGAL_PATHS: Record<LegalDoc, string> = {
  privacy: "/privacy",
  terms: "/terms",
  affiliate: "/affiliate-terms",
};

export const LEGAL_VALUES: Record<string, string> = {
  // Company
  company: "OptimaFlow Group",
  address: "Sweden (we work remotely, no public office)",
  website: "darilmi.com",
  // Contact (email values become mailto links once they are real addresses)
  privacyEmail: "kalid.automations@gmail.com",
  legalEmail: "kalid.automations@gmail.com",
  supportEmail: "kalid.automations@gmail.com",
  affiliateEmail: "kalid.automations@gmail.com",
  // Dates and law
  effectiveDate: "2026-12-04",
  governingLaw: "the laws of Sweden",
  courts: "the courts of Sweden",
  noticeDays: "30",
  // Data protection
  supervisoryAuthority: "the Swedish Authority for Privacy Protection (IMY)",
  dataRegion: "the European Union (Ireland)",
  backupRetention: "7 days",
  // Owner 2026-12-04: the company follows Swedish law and the GDPR. A lawyer should still confirm local rules where schools are.
  somaliaLaw: "",
  // Facts from the platform itself (see the data_exports and school deletion migrations)
  exportDays: "7",
  deleteDays: "30",
  // Affiliate program
  commission: "20",
  claimDays: "[CLAIM DAYS, e.g. 30]",
  statementDay: "[STATEMENT DAY, e.g. the 10th day]",
  payoutDays: "[PAYOUT DAYS, e.g. 15]",
  payoutCurrency: "[PAYOUT CURRENCY, e.g. US dollars]",
  minimumPayout: "[MINIMUM PAYOUT, e.g. USD 20]",
  disputeDays: "[DISPUTE DAYS, e.g. 60]",
};
