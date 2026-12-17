import { describe, expect, it } from "vitest";
import type { GrnInvoiceRecord } from "@/types";
import { prepareLegacyGrnInvoiceRecords } from "./grnInvoiceTrackerRepository";

const localRecord: GrnInvoiceRecord = {
  id: "legacy-id",
  poNumber: "po-123",
  poValue: 1250,
  deliveryStatus: "Delivered",
  grnStatus: "Waiting for GRN",
  grnNumber: "",
  invoiceSubmission: "Submitted",
  invoiceNumber: "INV-123",
  invoiceDate: "2026-12-14",
  paymentStatus: "Paid",
  expectedPaymentDate: "",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("GRN tracker legacy sync preparation", () => {
  it("keeps database records authoritative and normalizes new local records", () => {
    const records = prepareLegacyGrnInvoiceRecords(
      [localRecord, { ...localRecord, poValue: 2500 }],
      ["PO-EXISTING"],
    );

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      poNumber: "PO-123",
      poValue: 2500,
      invoiceSubmission: "Not Submitted",
      paymentStatus: "Not Started",
      expectedPaymentDate: "2027-01-14",
    });
  });

  it("does not copy local rows over existing company POs", () => {
    expect(prepareLegacyGrnInvoiceRecords([localRecord], [" Po-123 "])).toEqual([]);
  });
});
