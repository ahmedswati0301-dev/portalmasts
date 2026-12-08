import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createBlankDocument } from "@/services/documents";
import type { CompanySettings } from "@/types";
import { DocumentForm } from "./DocumentForm";

const settings: CompanySettings = {
  name: "Example LLC",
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

describe("DocumentForm page settings", () => {
  it("offers a one-page layout while keeping automatic pagination as the default", () => {
    const onFitOnePageChange = vi.fn();
    const doc = createBlankDocument("tax_invoice", settings, []);

    render(
      <DocumentForm
        doc={doc}
        isSaved={false}
        fitOnePage={false}
        onChange={vi.fn()}
        onFitOnePageChange={onFitOnePageChange}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Page layout" })).toHaveTextContent(
      "Automatic (current behavior)",
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Page layout" }));
    fireEvent.click(screen.getByRole("option", { name: "Fit to 1 page" }));

    expect(onFitOnePageChange).toHaveBeenCalledWith(true);
  });
});
