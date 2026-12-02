import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type PdfInput = {
  schoolName: string;
  studentName: string;
  admissionNumber: string;
  yearName: string;
  termLabel: string;
  title: string;
  labels: { subject: string; assessment: string; level: string; comment: string; published: string };
  rows: { subject: string; assessment: string; level: string }[];
  comment: string;
  publishedOn: string;
};

/** Standard PDF fonts only cover WinAnsi; replace anything else so a name never breaks the PDF. */
export function pdfSafe(text: string, max = 120): string {
  return Array.from(text.normalize("NFC"))
    .map((c) => (/[\x20-\x7E -ÿ]/.test(c) ? c : "?"))
    .join("").slice(0, max);
}

/** Wraps text to lines of at most `width` characters, breaking on spaces. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if ((line + " " + word).trim().length > width && line) { lines.push(line); line = word; }
    else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

/** One-page A4 report card in the Kenya CBC format (levels EE/ME/AE/BE). */
export async function buildReportCardPdf(input: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`${input.title} ${input.studentName}`));
  doc.setProducer("school-platform");
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let y = 790;
  const text = (s: string, x: number, size = 11, f = font) => page.drawText(pdfSafe(s), { x, y, size, font: f, color: rgb(0.1, 0.1, 0.1) });

  text(input.schoolName, 50, 16, bold); y -= 24;
  text(input.title, 50, 13, bold); y -= 20;
  text(`${input.studentName}  ·  ${input.admissionNumber}`, 50); y -= 16;
  text(`${input.yearName}  ·  ${input.termLabel}`, 50); y -= 28;

  text(input.labels.subject, 50, 11, bold); text(input.labels.assessment, 200, 11, bold); text(input.labels.level, 400, 11, bold);
  y -= 6;
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.5 });
  y -= 16;
  for (const r of input.rows.slice(0, 30)) {
    text(pdfSafe(r.subject, 28), 50); text(pdfSafe(r.assessment, 36), 200); text(pdfSafe(r.level, 34), 400);
    y -= 16;
  }
  y -= 16;
  text(input.labels.comment, 50, 11, bold); y -= 16;
  for (const line of wrap(pdfSafe(input.comment || "-", 1000), 90).slice(0, 12)) { text(line, 50); y -= 14; }
  y -= 20;
  text(`${input.labels.published}: ${input.publishedOn}`, 50, 9);
  return doc.save();
}
