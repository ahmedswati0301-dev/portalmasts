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
    const onTemplateChange = vi.fn();
    const doc = createBlankDocument("tax_invoice", settings, []);

    render(
      <DocumentForm
        doc={doc}
        isSaved={false}
        fitOnePage={false}
        template="default"
        onChange={vi.fn()}
        onFitOnePageChange={onFitOnePageChange}
        onTemplateChange={onTemplateChange}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Document template" })).toHaveTextContent(
      "Template 1 (Default)",
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Document template" }));
    expect(screen.getByRole("option", { name: "Template 2 (Premium Corporate)" })).toBeVisible();
    expect(screen.getByRole("option", { name: "Template 3 (Premium Corporate)" })).toBeVisible();
    fireEvent.click(screen.getByRole("option", { name: "Template 2 (Premium Corporate)" }));
    expect(onTemplateChange).toHaveBeenCalledWith("premium");

    expect(screen.getByRole("combobox", { name: "Page layout" })).toHaveTextContent(
      "Automatic (current behavior)",
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Page layout" }));
    fireEvent.click(screen.getByRole("option", { name: "Fit to 1 page" }));

    expect(onFitOnePageChange).toHaveBeenCalledWith(true);
  });
});

describe("quotation item margin", () => {
  it("adds the percentage only to selected item unit prices", () => {
    const doc = createBlankDocument("quotation", settings, []);
    doc.items = [
      { id: "item-1", code: "", description: "Selected", qty: 1, uom: "Nos", unitPrice: 100 },
      { id: "item-2", code: "", description: "Unselected", qty: 1, uom: "Nos", unitPrice: 50 },
    ];
    const onChange = vi.fn();

    render(
      <DocumentForm
        doc={doc}
        isSaved={false}
        fitOnePage={false}
        template="default"
        onChange={onChange}
        onFitOnePageChange={vi.fn()}
        onTemplateChange={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Margin %"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Select item 1 for margin" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply margin to selected" }));

    expect(onChange).toHaveBeenCalledWith({
      items: [
        expect.objectContaining({ id: "item-1", unitPrice: 110 }),
        expect.objectContaining({ id: "item-2", unitPrice: 50 }),
      ],
    });
  });

  it("applies the percentage to all items when all are selected", () => {
    const doc = createBlankDocument("quotation", settings, []);
    doc.items = [
      { id: "item-1", code: "", description: "First", qty: 1, uom: "Nos", unitPrice: 100 },
      { id: "item-2", code: "", description: "Second", qty: 1, uom: "Nos", unitPrice: 50 },
    ];
    const onChange = vi.fn();

    render(
      <DocumentForm
        doc={doc}
        isSaved={false}
        fitOnePage={false}
        template="default"
        onChange={onChange}
        onFitOnePageChange={vi.fn()}
        onTemplateChange={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Margin %"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Select all items for margin" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply margin to selected" }));

    expect(onChange).toHaveBeenCalledWith({
      items: [
        expect.objectContaining({ id: "item-1", unitPrice: 110 }),
        expect.objectContaining({ id: "item-2", unitPrice: 55 }),
      ],
    });
  });
});
