import { describe, expect, it } from "vitest";
import { createBlankDocument } from "@/services/documents";
import {
  mapPurchaseOrderToDocument,
  purchaseOrderPrintedTotalWarning,
} from "@/services/purchaseOrders";
import type { PurchaseOrderData } from "@/types";

const settings = {
  name: "MAS Tech",
  nameArabic: "",
  logo: "",
  address: "",
  phone: "",
  email: "",
  trn: "",
  supplierNo: "",
  website: "",
  signatoryName: "",
  signature: "",
  stamp: "",
  bank: {
    bankName: "",
    accountType: "",
    accountName: "",
    accountNumber: "",
    currencySwift: "",
    iban: "",
  },
  vatPercent: 5,
  currency: "AED",
  prefixes: { quotation: "QT-", delivery_note: "DN-", tax_invoice: "INV-" },
};

const po: PurchaseOrderData = {
  po_number: "PO-100",
  po_date: "2026-12-17",
  reference: "REF-1",
  quotation_ref: null,
  project_id: null,
  currency: "AED",
  customer: {
    company_name: "Buyer LLC",
    contact_person: "Buyer Contact",
    address: "Buyer Address",
    email: "buyer@example.com",
    phone: "+971",
    trn: "100",
  },
  items: [
    {
      item_code: "A1",
      description: "Cable",
      details: "Red",
      quantity: 2,
      unit: "Box",
      unit_price: 50,
      discount: null,
      vat_rate: null,
      amount: 100,
    },
  ],
  discount: null,
  vat_rate: 5,
  vat_amount: 5,
  subtotal: 100,
  grand_total: 105,
  delivery_address: "Site address",
  delivery_date: null,
  payment_terms: "Net 30",
  notes: "Handle carefully",
  page_count: 1,
};

describe("purchase order mapping", () => {
  it("maps buyer data and items without changing calculated totals", () => {
    const doc = createBlankDocument("quotation", settings, []);
    doc.number = "QT-ORIGINAL";
    doc.reference = "Existing request";
    const mapped = mapPurchaseOrderToDocument(doc, po);

    expect(mapped.customer.name).toBe("Buyer LLC");
    expect(mapped.customer.trn).toBe("100");
    expect(mapped.poNumber).toBe("PO-100");
    expect(mapped.items[0]).toMatchObject({
      code: "A1",
      description: "Cable - Red",
      qty: 2,
      unitPrice: 50,
    });
    expect(mapped.number).toBe("QT-ORIGINAL");
    expect(mapped.reference).toBe("REF-1");
    expect(mapped.date).toBe("2026-12-17");
  });

  it("maps buyer TRN while keeping prices off delivery notes", () => {
    const doc = createBlankDocument("delivery_note", settings, []);
    const mapped = mapPurchaseOrderToDocument(doc, po);

    expect(mapped.customer.trn).toBe("100");
    expect(mapped.items[0]?.unitPrice).toBe(0);
    expect(mapped.deliveryLocation).toBe("Site address");
  });

  it("reports printed total mismatches", () => {
    const doc = createBlankDocument("quotation", settings, []);
    const mapped = mapPurchaseOrderToDocument(doc, po);

    expect(purchaseOrderPrintedTotalWarning(mapped, { ...po, grand_total: 200 })).toContain(
      "printed total",
    );
  });

  it.each(["quotation", "delivery_note", "tax_invoice"] as const)(
    "maps PO details to the %s form without changing its number",
    (type) => {
      const doc = createBlankDocument(type, settings, []);
      doc.number = "DOC-ORIGINAL";
      const mapped = mapPurchaseOrderToDocument(doc, po);
      expect(mapped.poNumber).toBe("PO-100");
      expect(mapped.number).toBe("DOC-ORIGINAL");
      expect(mapped.customer.name).toBe("Buyer LLC");
    },
  );

  it("preserves existing fields and items when PO values are missing", () => {
    const doc = createBlankDocument("quotation", settings, []);
    doc.poNumber = "KEEP-PO";
    doc.reference = "KEEP-REF";
    doc.customer.name = "Keep Buyer";
    doc.items[0]!.description = "Keep Item";
    const missing: PurchaseOrderData = {
      ...po,
      po_number: null,
      po_date: null,
      reference: null,
      quotation_ref: null,
      project_id: null,
      customer: {
        company_name: null,
        contact_person: null,
        address: null,
        email: null,
        phone: null,
        trn: null,
      },
      items: [],
    };
    const mapped = mapPurchaseOrderToDocument(doc, missing);
    expect(mapped.poNumber).toBe("KEEP-PO");
    expect(mapped.reference).toBe("KEEP-REF");
    expect(mapped.customer.name).toBe("Keep Buyer");
    expect(mapped.items).toEqual(doc.items);
  });
});
