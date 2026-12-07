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
  it("uses the locked document code, Roman month, two-digit year, and four-digit serial", () => {
    expect(formatDocumentNumber("tax_invoice", "2026-12-02", 1)).toBe("MASTS-INV-XII-26-0001");
    expect(formatDocumentNumber("quotation", "2026-12-02", "42")).toBe("MASTS-QT-XII-26-0042");
    expect(formatDocumentNumber("delivery_note", "2026-11-02", 1)).toBe("MASTS-DN-XI-26-0001");
  });

  it("changes month and year while retaining the serial", () => {
    const serial = documentSerial("MASTS-INV-XII-26-0007");
    expect(formatDocumentNumber("tax_invoice", "2027-01-03", serial ?? 0)).toBe(
      "MASTS-INV-I-27-0007",
    );
    expect(updateDocumentNumberDate("tax_invoice", "MASTS-INV-XII-26-0007", "2027-01-03")).toBe(
      "MASTS-INV-I-27-0007",
    );
    expect(documentNumberPrefix("quotation", "2026-01-01")).toBe("MASTS-QT-I-26-");
  });

  it("continues the serial regardless of the previous month or year", () => {
    expect(
      nextDocumentNumber("quotation", "2027-01-01", [
        "MASTS-QT-XII-26-0008",
        "MASTS-QT-I-27-0003",
      ]),
    ).toBe("MASTS-QT-I-27-0009");
  });

  it("recognizes only numbers matching the current document date", () => {
    expect(isDocumentNumberForDate("tax_invoice", "2026-12-02", "MASTS-INV-XII-26-0001")).toBe(
      true,
    );
    expect(isDocumentNumberForDate("tax_invoice", "2027-01-02", "MASTS-INV-XII-26-0001")).toBe(
      false,
    );
    expect(documentSerial("INV-AGT-00003")).toBe(3);
    expect(documentSerial("MASTS-DN-XI-26-0000")).toBeNull();
  });

  it("rejects serials outside the fixed four-digit range", () => {
    expect(() => formatDocumentNumber("delivery_note", "2026-11-02", 0)).toThrow(
      "The document serial must be between 0001 and 9999.",
    );
    expect(() => nextDocumentNumber("tax_invoice", "2026-12-02", ["INV-AGT-09999"])).toThrow(
      "serial range is exhausted",
    );
  });
});
