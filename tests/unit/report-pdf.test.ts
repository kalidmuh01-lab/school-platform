import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildReportCardPdf, pdfSafe, wrap } from "@/lib/report-pdf";

describe("report card PDF", () => {
  it("replaces characters the standard font cannot draw", () => {
    expect(pdfSafe("Wanjiru Kamau")).toBe("Wanjiru Kamau");
    expect(pdfSafe("Zoë 王")).toBe("Zoë ?");
    expect(pdfSafe("x".repeat(500), 10)).toHaveLength(10);
  });

  it("wraps long comments", () => {
    expect(wrap("one two three four", 9)).toEqual(["one two", "three", "four"]);
    expect(wrap("", 10)).toEqual([]);
  });

  it("builds a one-page PDF", async () => {
    const bytes = await buildReportCardPdf({
      schoolName: "Alpha Academy", studentName: "Amani Otieno", admissionNumber: "A0001", yearName: "2026",
      termLabel: "Term 1", title: "Report card",
      labels: { subject: "Subject", assessment: "Assessment", level: "Level", comment: "Comment", published: "Published" },
      rows: [{ subject: "Mathematics", assessment: "Mid-term", level: "ME (Meeting Expectations)" }],
      comment: "Works hard. ".repeat(40), publishedOn: "2026-12-02",
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
