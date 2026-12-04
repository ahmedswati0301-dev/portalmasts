import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countFound, linesFromLayoutText, parseDocument } from "@/services/extraction/parse";
import type { DocType } from "@/types";

const own = {
  name: "Muhammad Arif Shafi Technical Services L.L.C.",
  trn: "104028171700003",
  email: "sales.mastechservice@gmail.com",
  phone: "+971 55 5911642",
};
const parse = (name: string, type: DocType) =>
  parseDocument(
    linesFromLayoutText(readFileSync(join(__dirname, "fixtures", name), "utf8")),
    own,
    type,
  );
const fixedColumns = (cells: string[], widths: number[]) =>
  cells.map((cell, index) => cell.padEnd(widths[index] ?? 0)).join("   ");

describe("extraction from the sample documents", () => {
  it("reads the delivery note", () => {
    const f = parse("delivery-note.txt", "delivery_note");
    expect(f.number).toBe("DN-AGT-00010");
    expect(f.date).toBe("2026-11-21");
    expect(f.poNumber).toBe("PO6311-0028694");
    expect(f.reference).toBe("PO6311-0027684");
    expect(f.customerName).toBe("Dubai Electricity and Water Authority PJSC");
    expect(f.customerAddress).toBe("Dubai, United Arab Emirates");
    expect(f.deliveryLocation).toBe("United Arab Emirates");
    expect(f.items).toHaveLength(2);
    expect(f.items[0]).toMatchObject({ code: "PE-0086130", qty: 18, uom: "Nos" });
    expect(f.items[0]?.description).toContain("Size 545 × 300 MM");
    expect(f.items[1]).toMatchObject({ code: "PE-0086130", qty: 8 });
    expect(f.notes).toContain("Items delivered in good condition.");
  });

  it("reads the tax invoice", () => {
    const f = parse("tax-invoice.txt", "tax_invoice");
    expect(f.number).toBe("INV-DMMY-001");
    expect(f.date).toBe("2026-12-02");
    expect(f.poNumber).toBe("PO6311-0030843");
    expect(f.customerName).toBe("AG POWER LLC");
    expect(f.customerAddress).toBe("DUBAI UNITED ARAB EMIRATES");
    expect(f.customerTrn).toBe("100073868000003");
    expect(f.paymentTerms).toBe("Cash / CDC / Bank Transfer");
    expect(f.items.map((i) => [i.qty, i.uom, i.unitPrice])).toEqual([
      [1, "Nos.", 5300],
      [1, "Nos.", 6850],
    ]);
    expect(f.items.map((i) => i.amount)).toEqual([5300, 6850]);
    expect(f.items[1]?.description).toContain("Concrete Chute Bucket");
    expect(f).toMatchObject({ subtotal: 12150, vat: 607.5, total: 12757.5 });
    expect(f.vatPercent).toBe(5);
  });

  it("extracts purchase-order details and item amounts from separate table columns", () => {
    const partyWidths = [30, 30, 44, 22, 18];
    const itemWidths = [8, 14, 58, 18, 14, 8, 8, 16, 18, 12, 26];
    const lines = [
      fixedColumns(
        ["Supplier Name", "Ship/Deliver To Client", "Bill To Location", "PO No.", "Date"],
        partyWidths,
      ),
      fixedColumns(
        [
          "Ain General Trading LLC",
          "GOLF District United Arab Emirates",
          "AG Power LLC, Dubai United Arab Emirates",
          "PO No. PO6311-0030843 / PR00167340",
          "Date 27 Oct 2026",
        ],
        partyWidths,
      ),
      fixedColumns(["", "", "TRN: 100073868000003", "", ""], partyWidths),
      "Payment Terms Payable 30 Days From the date of Invoice",
      fixedColumns(
        [
          "Sl. No.",
          "Item Number",
          "Description",
          "Instruction Type",
          "Remeasure Type",
          "Qty",
          "UOM",
          "Unit Price",
          "Amount Excl. VAT",
          "Tax Amt",
          "Total Amount (Incl. VAT)",
        ],
        itemWidths,
      ),
      fixedColumns(
        [
          "1",
          "PE-0089433",
          "Table Wood Cutting Machine",
          "",
          "",
          "1",
          "Nos.",
          "3,300.000",
          "3,300.00",
          "165.00",
          "3,465.00",
        ],
        itemWidths,
      ),
      fixedColumns(
        [
          "2",
          "PE-0089427",
          "Vibrator pocker Needle - 60mm",
          "",
          "",
          "2",
          "Nos.",
          "645.000",
          "1,290.00",
          "64.50",
          "1,354.50",
        ],
        itemWidths,
      ),
      "Total Amount (excl. VAT)                              4,590.00",
      "Tax Amount                                               229.50",
      "Grand Total                                            4,819.50",
    ].join("\n");
    const positioned = linesFromLayoutText(lines);
    const f = parseDocument(positioned, own, "tax_invoice");

    expect(f.poNumber).toBe("PO6311-0030843");
    expect(f.date).toBe("2026-10-27");
    expect(f.customerName).toBe("AG Power LLC");
    expect(f.customerAddress).toBe("Dubai United Arab Emirates");
    expect(f.customerTrn).toBe("100073868000003");
    expect(f.paymentTerms).toBe("Payable 30 Days From the date of Invoice");
    expect(f.items).toHaveLength(2);
    expect(f.items[0]).toMatchObject({
      code: "PE-0089433",
      description: "Table Wood Cutting Machine",
      qty: 1,
      uom: "Nos.",
      unitPrice: 3300,
      amount: 3300,
    });
    expect(f.items[1]).toMatchObject({
      code: "PE-0089427",
      qty: 2,
      unitPrice: 645,
      amount: 1290,
    });
    expect(f).toMatchObject({ subtotal: 4590, vat: 229.5, total: 4819.5, vatPercent: 5 });
  });

  it("reads the quotation", () => {
    const f = parse("quotation.txt", "quotation");
    expect(f.number).toBe("Q-MASTS-XII-03-26-0001");
    expect(f.date).toBe("2026-12-03");
    expect(f.validity).toBe("7 Days");
    expect(f.reference).toBe("R-000100541");
    expect(f.paymentTerms).toBe("100% Cash Advance");
    expect(f.customerName).toBe("Al Ghurair Food Holding L.L.C");
    expect(f.customerAddress).toBe("Dubai, United Arab Emirates");
    expect(f.items).toHaveLength(1);
    expect(f.items[0]).toMatchObject({ qty: 8, uom: "Each", unitPrice: 1650 });
    expect(f.items[0]?.description).toContain("HAND PALLET TRUCK");
    expect(f.total).toBe(13860);
    expect(f.notes.split("\n")).toHaveLength(5);
  });

  it("keeps the seller TRN out of customer fields when the customer TRN is absent", () => {
    const lines = linesFromLayoutText(`
      Supplier Details :                         Client (Bill To) Details :
      Example Seller LLC                         Acme Customer LLC
      TRN : 104028171700003                      Dubai UAE
      Invoice No : INV-100
    `);
    const fields = parseDocument(lines, own, "tax_invoice");
    expect(fields.customerName).toBe("Acme Customer LLC");
    expect(fields.customerTrn).toBe("");
  });

  it("distinguishes invoice and due dates and filters other document numbers", () => {
    const lines = linesFromLayoutText(`
      Invoice No : INV-100
      Quote No : Q-200
      Invoice Date : 02/12/2026
      Due Date : 02/01/2027
      VAT @ 5% : 5.00
      Grand Total : 105.00
    `);
    const invoice = parseDocument(lines, own, "tax_invoice");
    const quotation = parseDocument(lines, own, "quotation");
    expect(invoice.number).toBe("INV-100");
    expect(invoice.date).toBe("2026-12-02");
    expect(invoice.dueDate).toBe("2027-01-02");
    expect(invoice.vatPercent).toBe(5);
    expect(quotation.number).toBe("Q-200");
  });

  it("treats successfully read totals as a matching extraction", () => {
    const fields = parseDocument(
      linesFromLayoutText("Subtotal: 100.00\nGrand Total: 105.00"),
      own,
      "tax_invoice",
    );
    expect(fields.customerTrn).toBe("");
    expect(countFound(fields)).toBeGreaterThan(0);
  });
});
