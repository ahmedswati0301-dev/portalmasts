import { describe, expect, it } from "vitest";
import {
  documentNumberPrefix,
  documentSerial,
  formatDocumentNumber,
  isDocumentNumberForDate,
  nextDocumentNumber,
  updateDocumentNumberDate,
} from "./document-numbering";

describe("document numbering", () => {
  it("uses the locked document code, two-digit year, and five-digit serial", () => {
    expect(formatDocumentNumber("tax_invoice", "2026-12-02", 1)).toBe("MASTS-INV-26-XII-00001");
    expect(formatDocumentNumber("quotation", "2026-12-02", "42")).toBe("MASTS-QT-26-00042");
    expect(formatDocumentNumber("delivery_note", "2026-11-02", 1)).toBe("MASTS-DN-26-00001");
  });

  it("changes the year while retaining the serial", () => {
    const serial = documentSerial("MASTS-INV-26-XII-00007");
    expect(formatDocumentNumber("tax_invoice", "2027-01-03", serial ?? 0)).toBe(
      "MASTS-INV-27-I-00007",
    );
    expect(updateDocumentNumberDate("tax_invoice", "MASTS-INV-26-XII-00007", "2027-01-03")).toBe(
      "MASTS-INV-27-I-00007",
    );
    expect(documentNumberPrefix("quotation", "2026-01-01")).toBe("MASTS-QT-26-");
  });

  it("continues the serial regardless of the previous year", () => {
    expect(
      nextDocumentNumber("quotation", "2027-01-01", ["MASTS-QT-26-00008", "MASTS-QT-27-00003"]),
    ).toBe("MASTS-QT-27-00009");
  });

  it("starts tax invoices at 00001 for a new year", () => {
    expect(nextDocumentNumber("tax_invoice", "2027-01-01", ["MASTS-INV-26-XII-00042"])).toBe(
      "MASTS-INV-27-I-00001",
    );
  });

  it("uses the current year and Roman month in tax invoice numbers", () => {
    expect(formatDocumentNumber("tax_invoice", "2027-12-28", 1)).toBe(
      "MASTS-INV-27-XII-00001",
    );
  });

  it("recognizes only numbers matching the current document date", () => {
    expect(isDocumentNumberForDate("tax_invoice", "2026-12-02", "MASTS-INV-26-XII-00001")).toBe(true);
    expect(isDocumentNumberForDate("tax_invoice", "2027-01-02", "MASTS-INV-26-XII-00001")).toBe(false);
    expect(documentSerial("INV-AGT-00003")).toBe(3);
    expect(documentSerial("MASTS-DN-26-00000")).toBeNull();
    expect(isDocumentNumberForDate("tax_invoice", "2026-12-02", "MASTS-INV-XII-26-0001")).toBe(
      false,
    );
  });

  it("rejects serials outside the fixed five-digit range", () => {
    expect(() => formatDocumentNumber("delivery_note", "2026-11-02", 0)).toThrow(
      "The document serial must be between 00001 and 99999.",
    );
    expect(() =>
      nextDocumentNumber("tax_invoice", "2026-12-02", ["MASTS-INV-26-XII-99999"]),
    ).toThrow("serial range is exhausted");
  });
});
