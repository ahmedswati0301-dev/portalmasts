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
  items: [{
    item_code: "A1",
    description: "Cable",
    details: "Red",
    quantity: 2,
    unit: "Box",
    unit_price: 50,
    discount: null,
    vat_rate: null,
    amount: 100,
  }],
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
  });

  it("does not place buyer TRN or prices on delivery notes", () => {
    const doc = createBlankDocument("delivery_note", settings, []);
    const mapped = mapPurchaseOrderToDocument(doc, po);

    expect(mapped.customer.trn).toBe("");
    expect(mapped.items[0].unitPrice).toBe(0);
    expect(mapped.deliveryLocation).toBe("Site address");
  });

  it("reports printed total mismatches", () => {
    const doc = createBlankDocument("quotation", settings, []);
    const mapped = mapPurchaseOrderToDocument(doc, po);

    expect(purchaseOrderPrintedTotalWarning(mapped, { ...po, grand_total: 200 })).toContain("printed total");
  });
});
