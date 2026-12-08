import { describe, expect, it } from "vitest";
import type { DocumentRecord, ProfitLossRecord } from "@/types";
import {
  filterStatementInvoices,
  getStatementInvoices,
  totalStatementInvoices,
} from "./statement-of-account";

function invoice(overrides: Partial<DocumentRecord> = {}): DocumentRecord {
  return {
    id: "invoice-1",
    type: "tax_invoice",
    number: "INV-001",
    date: "2026-01-10",
    poNumber: "PO-01",
    reference: "",
    paymentTerms: "",
    validity: "",
    customer: {
      name: "Acme Ltd",
      address: "",
      attention: "",
      trn: "",
      phone: "",
      email: "",
    },
    deliveryLocation: "",
    items: [{ id: "item-1", code: "", description: "Service", qty: 1, uom: "EA", unitPrice: 100 }],
    vatPercent: 5,
    currency: "AED",
    notes: "",
    costBeforeVat: 0,
    status: "finalized",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

function paymentRecord(overrides: Partial<ProfitLossRecord> = {}): ProfitLossRecord {
  return {
    id: "record-1",
    paymentStatus: "unpaid",
    customerName: "Acme Ltd",
    customerTrn: "",
    invoiceNumber: "INV-001",
    poNumber: "",
    invoiceDate: "2026-01-10",
    invoiceAmount: 105,
    linkedInvoiceId: "invoice-1",
    costItems: [],
    costSubtotal: 0,
    costVat: 0,
    totalCost: 0,
    profitLoss: 0,
    marginPercentage: 0,
    createdAt: "",
    updatedAt: "",
    newlyAddedAt: null,
    ...overrides,
  };
}

describe("statement of account invoices", () => {
  it("uses finalized tax invoices, their calculated totals, and linked payment statuses", () => {
    const result = getStatementInvoices(
      [
        invoice(),
        invoice({ id: "draft", number: "DRAFT", status: "draft" }),
        invoice({ id: "quotation", number: "Q-1", type: "quotation" }),
      ],
      [paymentRecord({ paymentStatus: "paid" })],
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ amount: 105, paymentStatus: "paid" });
  });

  it("filters inclusively by date and payment status across customers", () => {
    const invoices = getStatementInvoices(
      [
        invoice(),
        invoice({
          id: "invoice-2",
          number: "INV-002",
          date: "2026-01-10",
          customer: { ...invoice().customer, name: "Other Ltd" },
        }),
      ],
      [
        paymentRecord({ paymentStatus: "unpaid" }),
        paymentRecord({
          id: "record-2",
          linkedInvoiceId: "invoice-2",
          invoiceNumber: "INV-002",
          paymentStatus: "processing",
        }),
      ],
    );

    const dateMatches = filterStatementInvoices(invoices, {
      fromDate: "2026-01-10",
      toDate: "2026-01-10",
      paymentStatus: "all",
    });
    expect(dateMatches.map(({ document }) => document.customer.name)).toEqual([
      "Acme Ltd",
      "Other Ltd",
    ]);

    const result = filterStatementInvoices(dateMatches, { paymentStatus: "unpaid" });

    expect(result.map(({ document }) => document.number)).toEqual(["INV-001"]);
    expect(totalStatementInvoices(result)).toBe(105);
  });

  it("does not classify invoices without a payment record as unpaid", () => {
    const invoices = getStatementInvoices([invoice()], []);

    expect(invoices[0]?.paymentStatus).toBe("unrecorded");
    expect(
      filterStatementInvoices(invoices, {
        paymentStatus: "unpaid",
      }),
    ).toEqual([]);
    expect(
      filterStatementInvoices(invoices, {
        paymentStatus: "all",
      }),
    ).toHaveLength(1);
  });

  it("includes Profit & Loss invoice records when their tax invoice is not saved", () => {
    const result = getStatementInvoices(
      [],
      [
        paymentRecord({
          linkedInvoiceId: null,
          customerName: "Record Customer",
          customerTrn: "TRN-1",
          invoiceNumber: "MANUAL-001",
          invoiceAmount: 125.5,
          paymentStatus: "processing",
        }),
      ],
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      amount: 125.5,
      paymentStatus: "processing",
      document: {
        number: "MANUAL-001",
        customer: { name: "Record Customer", trn: "TRN-1" },
      },
    });
  });
});
