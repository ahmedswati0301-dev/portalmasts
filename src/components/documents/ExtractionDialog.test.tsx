import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { extractFromFile } from "@/services/extraction";
import { ExtractionDialog } from "./ExtractionDialog";
import type { CompanySettings } from "@/types";

vi.mock("@/services/storage", () => ({
  storage: { purchaseOrders: { list: vi.fn().mockResolvedValue([]) } },
}));

vi.mock("@/services/purchaseOrders", () => ({
  findSavedPurchaseOrder: vi.fn().mockResolvedValue(null),
  hashFile: vi.fn().mockResolvedValue("pdf-hash"),
  PURCHASE_ORDER_ACCEPT: ".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf",
  PURCHASE_ORDER_MAX_BYTES: 10 * 1024 * 1024,
  savePurchaseOrder: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/services/extraction", () => ({
  extractFromFile: vi.fn().mockResolvedValue({
    text: "Purchase order text from page one and page two",
    fields: {},
    usedOcr: true,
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
  it("opens the purchase order upload flow and requires Extract Data", async () => {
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

    expect(await screen.findByText("Upload Your Purchase Order")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extract Data" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("reads every PDF page locally and sends text instead of the PDF file", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ ok: false, error: "Mocked response" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ExtractionDialog
        open
        type="tax_invoice"
        settings={settings}
        onApply={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const file = new File(["pdf"], "order.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByTestId("scan-input"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Extract Data" }));

    await screen.findByRole("alert");
    expect(extractFromFile).toHaveBeenCalledWith(
      file,
      {
        name: settings.name,
        trn: settings.trn,
        email: settings.email,
        phone: settings.phone,
      },
      "tax_invoice",
      expect.any(Function),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const requestBody = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    expect(requestBody.get("documentText")).toBe("Purchase order text from page one and page two");
    expect(requestBody.get("file")).toBeNull();
  });
});
