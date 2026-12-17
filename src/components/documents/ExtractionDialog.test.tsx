import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ExtractionDialog } from "./ExtractionDialog";
import type { CompanySettings } from "@/types";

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
});
