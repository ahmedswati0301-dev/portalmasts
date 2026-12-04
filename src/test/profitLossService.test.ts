import { describe, expect, it } from "vitest";
import { pnlByMonth, pnlSummary } from "@/services/calc";
import { combineFinancialEntries } from "@/services/profitLossService";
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
};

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
