import { describe, expect, it } from "vitest";
import { calculateProfitLoss, saveProfitLossRecord } from "@/services/profitLossRecords";

describe("calculateProfitLoss", () => {
  it("calculates cost subtotal, 5% VAT, profit, and margin", () => {
    expect(calculateProfitLoss(1000, [25.25, 74.75, 0])).toEqual({
      costSubtotal: 100,
      costVat: 5,
      totalCost: 105,
      profitLoss: 895,
      marginPercentage: 89.5,
    });
  });

  it("matches the reported invoice, VAT-inclusive cost, profit, and margin", () => {
    expect(calculateProfitLoss(75_782.7, [46_044.5])).toEqual({
      costSubtotal: 46_044.5,
      costVat: 2_302.23,
      totalCost: 48_346.73,
      profitLoss: 27_435.97,
      marginPercentage: 36.2,
    });
  });

  it("treats blank costs as zero and returns a safe margin for a zero invoice", () => {
    expect(calculateProfitLoss(0, [0, 0, 0])).toEqual({
      costSubtotal: 0,
      costVat: 0,
      totalCost: 0,
      profitLoss: 0,
      marginPercentage: 0,
    });
    expect(calculateProfitLoss(0, [20])).toMatchObject({
      costSubtotal: 20,
      costVat: 1,
      totalCost: 21,
      profitLoss: -21,
      marginPercentage: 0,
    });
  });

  it("rounds negative margin values consistently with numeric database rounding", () => {
    expect(calculateProfitLoss(200, [190.52]).marginPercentage).toBe(-0.03);
  });

  it("requires at least one cost item when saving a Profit & Loss record", async () => {
    await expect(
      saveProfitLossRecord({
        customerName: "Customer",
        customerTrn: "",
        invoiceNumber: "INV-001",
        poNumber: "",
        invoiceDate: "2026-12-04",
        invoiceAmount: 100,
        linkedInvoiceId: null,
        costItems: [],
      }),
    ).rejects.toThrow("Enter at least one cost amount.");
  });
});
