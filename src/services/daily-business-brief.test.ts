import { describe, expect, it } from "vitest";
import {
  getDailyBusinessFollowUps,
  millisecondsUntilNextLocalMidnight,
} from "./daily-business-brief";
import type { GrnInvoiceRecord, ProfitLossRecord } from "@/types";

function grnRecord(overrides: Partial<GrnInvoiceRecord> = {}): GrnInvoiceRecord {
  return {
    id: "po-1",
    poNumber: "PO-001",
    poValue: 100,
    deliveryStatus: "Delivered",
    grnStatus: "Waiting for GRN",
    grnNumber: "",
    invoiceSubmission: "Not Submitted",
    invoiceNumber: "",
    invoiceDate: "",
    paymentStatus: "Not Started",
    expectedPaymentDate: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function invoiceRecord(overrides: Partial<ProfitLossRecord> = {}): ProfitLossRecord {
  return {
    id: "invoice-1",
    paymentStatus: "unpaid",
    customerName: "Customer",
    customerTrn: "",
    invoiceNumber: "INV-001",
    poNumber: "",
    invoiceDate: "2026-11-01",
    invoiceAmount: 250,
    linkedInvoiceId: null,
    costItems: [],
    costSubtotal: 0,
    costVat: 0,
    totalCost: 0,
    profitLoss: 250,
    marginPercentage: 100,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    newlyAddedAt: null,
    ...overrides,
  };
}

describe("getDailyBusinessFollowUps", () => {
  it("only includes delivered POs awaiting GRN and sorts the oldest update first", () => {
    const result = getDailyBusinessFollowUps(
      [
        grnRecord({ id: "newer", poNumber: "PO-NEW", updatedAt: "2026-12-10T00:00:00.000Z" }),
        grnRecord({ id: "pending-delivery", deliveryStatus: "Pending" }),
        grnRecord({ id: "grn-done", grnStatus: "GRN Updated" }),
        grnRecord({ id: "older", poNumber: "PO-OLD", updatedAt: "2026-12-02T00:00:00.000Z" }),
      ],
      [],
      "2026-12-21",
    );

    expect(result.pendingGrn.map((record) => record.id)).toEqual(["older", "newer"]);
    expect(result.pendingGrnValue).toBe(200);
  });

  it("prioritizes overdue unpaid invoices and excludes paid invoices", () => {
    const result = getDailyBusinessFollowUps(
      [],
      [
        invoiceRecord({ id: "processing", paymentStatus: "processing", invoiceDate: "2026-12-01" }),
        invoiceRecord({ id: "paid", paymentStatus: "paid" }),
        invoiceRecord({ id: "overdue", invoiceDate: "2026-10-01", invoiceAmount: 500 }),
      ],
      "2026-12-21",
    );

    expect(result.pendingPayments.map((record) => record.id)).toEqual(["overdue", "processing"]);
    expect(result.pendingPaymentValue).toBe(750);
    expect(result.overduePayments.map((record) => record.id)).toEqual(["overdue"]);
  });
});

describe("millisecondsUntilNextLocalMidnight", () => {
  it("schedules the refresh just after the next local midnight", () => {
    const now = new Date(2026, 11, 21, 23, 59, 59, 900);

    expect(millisecondsUntilNextLocalMidnight(now)).toBe(150);
  });
});
