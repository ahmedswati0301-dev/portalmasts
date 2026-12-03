import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { linesFromLayoutText, parseDocument } from "@/services/extraction/parse";

const own = {
  name: "Muhammad Arif Shafi Technical Services L.L.C.",
  trn: "104028171700003",
  email: "sales.mastechservice@gmail.com",
  phone: "+971 55 5911642",
};
const parse = (name: string) =>
  parseDocument(linesFromLayoutText(readFileSync(join(__dirname, "fixtures", name), "utf8")), own);

describe("extraction from the sample documents", () => {
  it("reads the delivery note", () => {
    const f = parse("delivery-note.txt");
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
    const f = parse("tax-invoice.txt");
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
    expect(f.items[1]?.description).toContain("Concrete Chute Bucket");
    expect(f).toMatchObject({ subtotal: 12150, vat: 607.5, total: 12757.5 });
  });

  it("reads the quotation", () => {
    const f = parse("quotation.txt");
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
});
