import { describe, expect, it } from "vitest";
import { copyDocumentToType } from "./documents";
import type { CompanySettings, DocumentRecord } from "@/types";

const settings: CompanySettings = {
  name: "MAS TECH L.L.C.",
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
    currencySwift: "",
    accountNumber: "",
    iban: "",
  },
  vatPercent: 5,
  currency: "AED",
  prefixes: { quotation: "QT-", delivery_note: "DN-", tax_invoice: "INV-" },
};

const quotation: DocumentRecord = {
  id: "quotation-1",
  type: "quotation",
  number: "QT-20261221-00001",
  date: "2026-12-21",
  poNumber: "PO-45",
  reference: "REF-12",
  paymentTerms: "30 days",
  validity: "7 Days",
  customer: {
    name: "Customer LLC",
    address: "Dubai",
    attention: "A. Person",
    trn: "100",
    phone: "123",
    email: "customer@example.com",
  },
  deliveryLocation: "Warehouse 1",
  items: [
    {
      id: "item-1",
      code: "W-1",
      description: "Widget",
      qty: 2,
      uom: "Nos",
      unitPrice: 10,
      unitCost: 6,
    },
  ],
  vatPercent: 5,
  currency: "AED",
  notes: "Handle with care",
  costBeforeVat: 0,
  status: "finalized",
  createdAt: "2026-12-21T08:00:00.000Z",
  updatedAt: "2026-12-21T08:00:00.000Z",
};

describe("copyDocumentToType", () => {
  it("copies compatible quotation details into a new draft tax invoice", () => {
    const converted = copyDocumentToType(quotation, "tax_invoice", settings, []);

    expect(converted).toMatchObject({
      type: "tax_invoice",
      status: "draft",
      poNumber: "PO-45",
      reference: "REF-12",
      paymentTerms: "30 days",
      customer: quotation.customer,
      deliveryLocation: "Warehouse 1",
      items: [{ code: "W-1", description: "Widget", qty: 2, unitPrice: 10, unitCost: 6 }],
      vatPercent: 5,
      currency: "AED",
      notes: "Handle with care",
      costBeforeVat: 12,
    });
    expect(converted.number).not.toBe(quotation.number);
    expect(converted.items[0]?.id).not.toBe("item-1");
    expect(quotation.items[0]?.id).toBe("item-1");
  });

  it("keeps target document numbering unique and leaves the source untouched", () => {
    const converted = copyDocumentToType(quotation, "delivery_note", settings, [
      "DN-20261221-00001",
    ]);

    expect(converted.number).not.toBe("DN-20261221-00001");
    expect(converted.type).toBe("delivery_note");
    expect(converted.customer).toEqual(quotation.customer);
    expect(converted.items).toHaveLength(1);
    expect(quotation).toEqual(
      expect.objectContaining({ type: "quotation", number: "QT-20261221-00001" }),
    );
  });
});
