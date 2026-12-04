import { describe, expect, it } from "vitest";
import { amountInWords, documentTotals, nextDocumentNumber, pnlSummary } from "@/services/calc";

const item = (qty: number, unitPrice: number) => ({
  id: `${qty}-${unitPrice}`,
  code: "",
  description: "x",
  qty,
  uom: "Nos",
  unitPrice,
});

describe("document totals", () => {
  it("adds 5% VAT to the subtotal, as on the sample tax invoice", () => {
    const totals = documentTotals({ items: [item(1, 5300), item(1, 6850)], vatPercent: 5 });
    expect(totals).toMatchObject({ subtotal: 12150, vat: 607.5, total: 12757.5, totalQty: 2 });
  });
});

describe("amount in words", () => {
  it("matches the wording printed on the sample documents", () => {
    expect(amountInWords(12757.5, "AED")).toBe(
      "UAE Dirhams Twelve Thousand Seven Hundred Fifty Seven and Fifty Fils Only",
    );
    expect(amountInWords(13860, "AED")).toBe(
      "UAE Dirhams Thirteen Thousand Eight Hundred Sixty Only",
    );
  });
});

describe("document numbering", () => {
  it("continues from the highest number used with the prefix", () => {
    expect(nextDocumentNumber("DN-AGT-", ["DN-AGT-00009", "DN-AGT-00003", "QT-AGT-00040"])).toBe(
      "DN-AGT-00010",
    );
    expect(nextDocumentNumber("QT-AGT-", [])).toBe("QT-AGT-00001");
  });
});

describe("profit and loss", () => {
  it("uses output VAT and revenue less pre-VAT cost without inventing input VAT", () => {
    const summary = pnlSummary([
      {
        id: "1",
        invoiceNo: "A",
        date: "2026-12-01",
        customer: "",
        invoiceAmount: 1000,
        costBeforeVat: 600,
        vatAmount: 50,
        inputVatAmount: null,
        status: "finalized",
        source: "tax_invoice",
        profitLoss: 400,
      },
    ]);
    expect(summary).toMatchObject({
      costBeforeVat: 600,
      vat: 50,
      costInclVat: null,
      profit: 400,
      margin: 40,
    });
  });

  it("reports pre-VAT cost separately while calculating the inclusive-cost margin", () => {
    const summary = pnlSummary([
      {
        id: "1",
        invoiceNo: "A",
        date: "2026-12-01",
        customer: "",
        invoiceAmount: 75_782.7,
        costBeforeVat: 46_044.5,
        vatAmount: null,
        inputVatAmount: 2_302.23,
        status: "finalized",
        source: "profit_loss_record",
        profitLoss: 27_435.97,
      },
    ]);

    expect(summary).toMatchObject({
      invoiceAmount: 75_782.7,
      costBeforeVat: 46_044.5,
      costInclVat: 48_346.73,
      profit: 27_435.97,
      margin: 36.2,
    });
  });

  it("excludes drafts and cancelled invoices from totals and monthly history", () => {
    const records = [
      {
        id: "1",
        invoiceNo: "A",
        date: "2026-12-01",
        customer: "",
        invoiceAmount: 1000,
        costBeforeVat: 600,
        vatAmount: 50,
        inputVatAmount: null,
        status: "finalized" as const,
        source: "tax_invoice" as const,
        profitLoss: 400,
      },
      {
        id: "2",
        invoiceNo: "B",
        date: "2026-12-02",
        customer: "",
        invoiceAmount: 500,
        costBeforeVat: 200,
        vatAmount: 25,
        inputVatAmount: null,
        status: "draft" as const,
        source: "tax_invoice" as const,
        profitLoss: 300,
      },
      {
        id: "3",
        invoiceNo: "C",
        date: "2026-12-03",
        customer: "",
        invoiceAmount: 200,
        costBeforeVat: 100,
        vatAmount: 10,
        inputVatAmount: null,
        status: "cancelled" as const,
        source: "tax_invoice" as const,
        profitLoss: 100,
      },
    ];
    expect(pnlSummary(records).count).toBe(1);
    expect(pnlSummary(records).invoiceAmount).toBe(1000);
  });
});
