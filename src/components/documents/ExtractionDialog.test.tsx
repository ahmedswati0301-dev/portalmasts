import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExtractionDialog } from "./ExtractionDialog";
import type { CompanySettings } from "@/types";

vi.mock("@/services/storage", () => ({
  storage: { purchaseOrders: { list: vi.fn().mockResolvedValue([]) } },
}));

vi.mock("@/services/purchaseOrders", () => ({
  findSavedPurchaseOrder: vi.fn().mockResolvedValue(null),
  hashFile: vi.fn().mockResolvedValue("pdf-hash"),
  PURCHASE_ORDER_ACCEPT:
    ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf",
  PURCHASE_ORDER_MAX_BYTES: 25 * 1024 * 1024,
  savePurchaseOrder: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/services/extraction", () => ({
  extractFromFile: vi.fn().mockResolvedValue({
    text: `Purchase Order
PO No.: PO-AB-001
PO Date: 24/12/2026
Buyer: Bright Buyer LLC
Supplier: Example Seller
Description Qty UOM Unit Price Amount
1 Copper cable 2 pcs 1,250.00 2,500.00`,
    fields: {},
    usedOcr: true,
    pageCount: 1,
    lines: [],
  }),
}));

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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ExtractionDialog", () => {
  it("opens the purchase order upload flow and requires an upload", async () => {
    const onClose = vi.fn();
    render(
      <ExtractionDialog
        open
        type="tax_invoice"
        settings={settings}
        onApply={vi.fn()}
        onClose={onClose}
      />,
    );

    expect(await screen.findByText("Extract PO details")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extract PO" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("extracts a PDF locally, allows correction, and applies only after confirmation", async () => {
    const onApply = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ExtractionDialog
        open
        type="tax_invoice"
        settings={settings}
        onApply={onApply}
        onClose={vi.fn()}
      />,
    );

    const file = new File(["pdf"], "order.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("scan-input"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Extract PO" }));

    expect(await screen.findByDisplayValue("PO-AB-001")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Bright Buyer LLC")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Put PO details into document" }),
    ).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.change(screen.getByDisplayValue("Copper cable"), {
      target: { value: "Copper wire" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Put PO details into document" }));

    await waitFor(() => expect(onApply).toHaveBeenCalledOnce());
    expect(onApply.mock.calls[0]?.[0].items[0]?.description).toBe("Copper wire");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
