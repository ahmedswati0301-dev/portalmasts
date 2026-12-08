import { describe, expect, it } from "vitest";
import { pnlByMonth, pnlSummary } from "@/services/calc";
import { combineFinancialEntries } from "@/services/profitLossService";
import {
  classifyProfitLossPaymentCategory,
  isProfitLossRecordNewlyAdded,
  summarizeProfitLossPaymentStatuses,
} from "@/services/profitLossRecords";
import type { DocumentRecord, ProfitLossRecord } from "@/types";

const taxInvoice: DocumentRecord = {
  id: "tax-1",
  type: "tax_invoice",
  number: "TAX-001",
  date: "2026-12-01",
  poNumber: "",
  reference: "",
  paymentTerms: "",
  validity: "",
  customer: {
    name: "Tax Customer",
    address: "",
    attention: "",
    trn: "",
    phone: "",
    email: "",
  },
  deliveryLocation: "",
  items: [{ id: "line-1", code: "", description: "Item", qty: 1, uom: "Nos", unitPrice: 200 }],
  vatPercent: 5,
  currency: "AED",
  notes: "",
  costBeforeVat: 50,
  status: "finalized",
  createdAt: "",
  updatedAt: "",
};

const manualRecord: ProfitLossRecord = {
  id: "pnl-1",
  paymentStatus: "unpaid",
  customerName: "Manual Customer",
  customerTrn: "",
  invoiceNumber: "MAN-001",
  poNumber: "",
  invoiceDate: "2026-12-03",
  invoiceAmount: 1000,
  linkedInvoiceId: null,
  costItems: [],
  costSubtotal: 100,
  costVat: 5,
  totalCost: 105,
  profitLoss: 895,
  marginPercentage: 89.5,
  createdAt: "",
  updatedAt: "",
  newlyAddedAt: null,
};

describe("Profit & Loss newly-added badge", () => {
  it("shows only for timestamps within the previous seven days", () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    const sevenDays = 7 * 24 * 60 * 60 * 1000;

    expect(isProfitLossRecordNewlyAdded(new Date(now - sevenDays).toISOString(), now)).toBe(true);
    expect(isProfitLossRecordNewlyAdded(new Date(now - sevenDays - 1).toISOString(), now)).toBe(
      false,
    );
    expect(isProfitLossRecordNewlyAdded(new Date(now + 1).toISOString(), now)).toBe(false);
    expect(isProfitLossRecordNewlyAdded(null, now)).toBe(false);
  });
});

describe("Profit & Loss payment status analysis", () => {
  it("classifies paid invoices independently and applies the 30-day cutoff", () => {
    expect(
      classifyProfitLossPaymentCategory(
        { ...manualRecord, invoiceDate: "2026-12-02" },
        "2026-12-31",
      ),
    ).toBe("processing");
    expect(
      classifyProfitLossPaymentCategory(
        { ...manualRecord, invoiceDate: "2026-12-01" },
        "2026-12-31",
      ),
    ).toBe("overdue");
    expect(
      classifyProfitLossPaymentCategory(
        { ...manualRecord, paymentStatus: "paid", invoiceDate: "2026-01-01" },
        "2026-12-31",
      ),
    ).toBe("paid");
  });

  it("groups unpaid invoices under 30 days as processing and marks day 30 overdue", () => {
    const records: ProfitLossRecord[] = [
      { ...manualRecord, id: "paid", paymentStatus: "paid", invoiceDate: "2026-10-01" },
      {
        ...manualRecord,
        id: "processing",
        paymentStatus: "processing",
        invoiceDate: "2026-12-30",
      },
      { ...manualRecord, id: "overdue", invoiceDate: "2026-12-01" },
      {
        ...manualRecord,
        id: "processing-overdue",
        paymentStatus: "processing",
        invoiceDate: "2026-12-01",
      },
      { ...manualRecord, id: "unpaid", invoiceDate: "2026-12-02" },
    ];

    expect(summarizeProfitLossPaymentStatuses(records, "2026-12-31")).toEqual({
      paid: 1,
      processing: 2,
      overdue: 2,
      total: 5,
    });
  });
});

describe("combined financial entries", () => {
  it("includes standalone P&L records, deduplicates linked rows, and aggregates by month", () => {
    const linkedRecord = {
      ...manualRecord,
      id: "pnl-linked",
      invoiceNumber: taxInvoice.number,
      linkedInvoiceId: taxInvoice.id,
    };
    const entries = combineFinancialEntries([taxInvoice], [manualRecord, linkedRecord]);
    const summary = pnlSummary(entries);

    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.source)).toEqual(["profit_loss_record", "tax_invoice"]);
    expect(summary).toMatchObject({
      count: 2,
      invoiceAmount: 1210,
      costBeforeVat: 150,
      vat: null,
      costInclVat: null,
      profit: 1045,
    });
    expect(pnlByMonth(entries)).toMatchObject([
      { month: "2026-12", count: 2, invoiceAmount: 1210, profit: 1045, vat: null },
    ]);
  });
});
