import { describe, expect, it } from "vitest";
import type { GrnInvoiceRecord } from "@/types";
import {
  buildGrnInvoiceWorkbook,
  currentGrnInvoiceStage,
  enforceGrnInvoiceWorkflow,
  expectedPaymentDateFromInvoiceDate,
  parseGrnInvoiceWorkbook,
} from "./grn-invoice-tracker";

const sampleRecord: GrnInvoiceRecord = {
  id: "po-1",
  poNumber: "PO-123",
  poValue: 36750,
  deliveryStatus: "Delivered",
  grnStatus: "GRN Updated",
  grnNumber: "GRN-456",
  invoiceSubmission: "Submitted",
  invoiceNumber: "INV-789",
  invoiceDate: "2026-12-14",
  paymentStatus: "Submitted",
  expectedPaymentDate: "2027-01-15",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

function blobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("Workbook did not return an ArrayBuffer."));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the workbook."));
    reader.readAsArrayBuffer(blob);
  });
}

describe("GRN and invoice tracker", () => {
  it("derives the active PO workflow stage from its statuses", () => {
    expect(currentGrnInvoiceStage(sampleRecord)).toBe("Awaiting Payment");
    expect(currentGrnInvoiceStage({ ...sampleRecord, paymentStatus: "Paid" })).toBe("Completed");
    expect(
      currentGrnInvoiceStage({
        ...sampleRecord,
        invoiceSubmission: "Not Submitted",
        grnStatus: "Waiting for GRN",
      }),
    ).toBe("Awaiting GRN");
    expect(
      currentGrnInvoiceStage({
        ...sampleRecord,
        invoiceSubmission: "Not Submitted",
      }),
    ).toBe("Awaiting Invoice");
  });

  it("blocks invoice submission and payment until their preceding stages are complete", () => {
    expect(
      enforceGrnInvoiceWorkflow({
        ...sampleRecord,
        grnStatus: "Waiting for GRN",
        invoiceSubmission: "Submitted",
        paymentStatus: "Paid",
        expectedPaymentDate: "2027-01-15",
      }),
    ).toMatchObject({
      invoiceSubmission: "Not Submitted",
      paymentStatus: "Not Started",
      expectedPaymentDate: "2027-01-15",
    });
    expect(
      enforceGrnInvoiceWorkflow({
        ...sampleRecord,
        invoiceSubmission: "Not Submitted",
        paymentStatus: "Approved",
        expectedPaymentDate: "2027-01-15",
      }),
    ).toMatchObject({ paymentStatus: "Not Started", expectedPaymentDate: "2027-01-15" });
  });

  it("defaults payment due dates to one calendar month after the invoice date", () => {
    expect(expectedPaymentDateFromInvoiceDate("2026-12-14")).toBe("2027-01-14");
    expect(expectedPaymentDateFromInvoiceDate("2026-01-31")).toBe("2026-02-28");
    expect(expectedPaymentDateFromInvoiceDate("2024-01-31")).toBe("2024-02-29");
    expect(expectedPaymentDateFromInvoiceDate("")).toBe("");
    expect(
      enforceGrnInvoiceWorkflow({ ...sampleRecord, expectedPaymentDate: "" }).expectedPaymentDate,
    ).toBe("2027-01-14");
  });

  it("exports a tracker workbook that can be imported without losing PO details", async () => {
    const workbook = await buildGrnInvoiceWorkbook([sampleRecord]);
    const imported = await parseGrnInvoiceWorkbook(await blobAsArrayBuffer(workbook));

    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({
      poNumber: sampleRecord.poNumber,
      poValue: sampleRecord.poValue,
      grnNumber: sampleRecord.grnNumber,
      invoiceNumber: sampleRecord.invoiceNumber,
      invoiceDate: sampleRecord.invoiceDate,
      paymentStatus: sampleRecord.paymentStatus,
      expectedPaymentDate: sampleRecord.expectedPaymentDate,
    });
  });

  it("reports invalid PO values with the spreadsheet row number", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Tracker");
    sheet.addRow(["PO Number", "PO Value (AED)"]);
    sheet.addRow(["PO-INVALID", -10]);
    const file = await workbook.xlsx.writeBuffer();

    await expect(parseGrnInvoiceWorkbook(file as ArrayBuffer)).rejects.toThrow(
      "Row 2: PO Value must be a non-negative number.",
    );
  });
});
