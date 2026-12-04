/**
 * Facts used in the privacy policy, terms of service and affiliate terms (/privacy, /terms,
 * /affiliate-terms). The texts live in the translation files under "legal" and refer to these
 * values as {tokens}. Every value in [BRACKETS] is a placeholder the owner must fill in before
 * real schools use the platform; the pages highlight them.
 *
 * Keep LEGAL_DRAFT true until a lawyer has reviewed the texts (Kenya, Somalia, Somaliland) and a
 * native Somali speaker has checked the Somali version. While it is true, every page shows a
 * "Draft" badge.
 */
export const LEGAL_DRAFT = true;

/** Date shown as "Last updated" (YYYY-MM-DD). Change it whenever a text changes. */
export const LEGAL_LAST_UPDATED = "2026-12-03";

export const LEGAL_DOCS = ["privacy", "terms", "affiliate"] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];

export const LEGAL_PATHS: Record<LegalDoc, string> = {
  privacy: "/privacy",
  terms: "/terms",
  affiliate: "/affiliate-terms",
};

export const LEGAL_VALUES: Record<string, string> = {
  // Company
  company: "[COMPANY LEGAL NAME]",
  address: "[REGISTERED ADDRESS]",
  registration: "[COMPANY REGISTRATION NUMBER]",
  website: "darilmi.com",
  // Contact (email values become mailto links once they are real addresses)
  privacyEmail: "[PRIVACY EMAIL, e.g. privacy@darilmi.com]",
  legalEmail: "[LEGAL EMAIL, e.g. legal@darilmi.com]",
  supportEmail: "[SUPPORT EMAIL, e.g. support@darilmi.com]",
  affiliateEmail: "[AFFILIATE EMAIL, e.g. affiliates@darilmi.com]",
  // Dates and law
  effectiveDate: "[EFFECTIVE DATE]",
  governingLaw: "[GOVERNING LAW, e.g. the laws of Kenya]",
  courts: "[COURTS, e.g. the courts of Nairobi, Kenya]",
  noticeDays: "[NOTICE DAYS, e.g. 30]",
  // Data protection
  odpcRegistration: "[ODPC REGISTRATION NUMBER]",
  dataRegion: "[HOSTING REGION, e.g. the European Union (Frankfurt)]",
  backupRetention: "[BACKUP RETENTION, e.g. 7 days]",
  somaliaLaw: "[LAWYER TO CONFIRM: the data protection laws and the authority for complaints in Somalia and in Somaliland]",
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
