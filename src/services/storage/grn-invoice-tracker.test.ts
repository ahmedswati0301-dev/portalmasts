import { beforeEach, describe, expect, it } from "vitest";
import { legacyGrnInvoiceTrackerStorage } from "@/services/storage";

const storageKey = "ds.grn-invoice-tracker";

beforeEach(() => {
  const entries = new Map<string, string>();
  const localStorage: Storage = {
    get length() {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: (key) => entries.get(key) ?? null,
    key: (index) => [...entries.keys()][index] ?? null,
    removeItem: (key) => entries.delete(key),
    setItem: (key, value) => entries.set(key, value),
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: localStorage });
});

describe("GRN invoice tracker local storage seed", () => {
  it("initializes the starter POs from the shared tracker sheet", async () => {
    window.localStorage.removeItem(storageKey);

    const records = await legacyGrnInvoiceTrackerStorage.list();

    expect(records).toHaveLength(8);
    expect(records.map((record) => [record.poNumber, record.invoiceNumber])).toEqual([
      ["PO3143119379", "MASTS-INV-26-0014A"],
      ["PO3113156663", "MASTS-INV-XII-26-0001"],
      ["PO6311-002767", "372-2026"],
      ["PO3147003692", "INV-MASTS-380-2026"],
      ["PO6321-000575", "TAX INVOICE 370-2026"],
      ["PO6311-002869", "MASTS-373-2026"],
      ["PO6311-002768", "371-2026"],
      ["PO6311-001993", "MASTS/349-2026"],
    ]);
    expect(records.map((record) => record.paymentStatus)).toEqual([
      "Not Started",
      "Invoiced",
      "Approved",
      "Paid",
      "Submitted",
      "Submitted",
      "Submitted",
      "Submitted",
    ]);
    expect(records[0]).toMatchObject({
      grnStatus: "Waiting for GRN",
      invoiceSubmission: "Not Submitted",
      expectedPaymentDate: "2027-01-14",
    });
    expect(JSON.parse(window.localStorage.getItem(storageKey) ?? "[]")).toHaveLength(8);
  });
});
