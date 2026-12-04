import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExtractionDialog } from "./ExtractionDialog";
import type { ExtractionResult } from "@/services/extraction";
import type { CompanySettings } from "@/types";

const mocks = vi.hoisted(() => ({
  extractFromFile: vi.fn(),
}));

vi.mock("@/services/extraction", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/extraction")>();
  return { ...actual, extractFromFile: mocks.extractFromFile };
});

const settings: CompanySettings = {
  name: "Example Seller",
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

const emptyResult: ExtractionResult = {
  text: "unrelated scanned document text",
  usedOcr: true,
  fields: {
    number: "",
    date: "",
    dueDate: "",
    poNumber: "",
    reference: "",
    paymentTerms: "",
    validity: "",
    customerName: "",
    customerAddress: "",
    customerTrn: "",
    customerAttention: "",
    customerPhone: "",
    customerEmail: "",
    deliveryLocation: "",
    notes: "",
    items: [],
    subtotal: 0,
    vat: 0,
    total: 0,
    vatPercent: 0,
    discount: 0,
  },
};

describe("ExtractionDialog", () => {
  beforeEach(() => {
    mocks.extractFromFile.mockResolvedValue(emptyResult);
  });

  it("shows unmatched OCR text as a successful result and lets the user continue", async () => {
    const onClose = vi.fn();
    render(
      <ExtractionDialog
        file={new File(["image"], "scan.png", { type: "image/png" })}
        type="tax_invoice"
        settings={settings}
        onApply={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(
      await screen.findByText(
        "Text extracted. No matching fields found. You can enter the details manually.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("unrelated scanned document text")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
