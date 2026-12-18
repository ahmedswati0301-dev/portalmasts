import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DocumentRecord } from "@/types";
import { DocumentStudio } from "./DocumentStudio";

const mocks = vi.hoisted(() => ({
  documents: {
    data: undefined as DocumentRecord[] | undefined,
    isError: true,
    error: { message: "Invoice relation is unavailable." },
    isFetching: false,
    refetch: vi.fn(async () => ({ data: [] })),
  },
  saveDocument: vi.fn(),
  saveSettings: vi.fn(),
  drafts: {
    data: [],
    refetch: vi.fn(async () => ({ data: [] })),
  },
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/use-data", () => ({
  useDocumentDrafts: () => mocks.drafts,
  useDocuments: () => mocks.documents,
  useRemoveDocumentDraft: () => ({ mutate: vi.fn() }),
  useSaveDocument: () => ({ mutate: mocks.saveDocument, isPending: false }),
  useSaveDocumentDraft: () => ({ mutate: vi.fn() }),
  useSaveSettings: () => ({ mutate: mocks.saveSettings }),
  useSettings: () => ({
    data: {
      prefixes: { quotation: "QT-", delivery_note: "DN-", tax_invoice: "INV-" },
      vatPercent: 5,
      currency: "AED",
    },
  }),
}));
vi.mock("./DocumentForm", () => ({
  DocumentForm: ({
    doc,
    onChange,
    saveUnavailable,
    template,
    onTemplateChange,
  }: {
    doc: DocumentRecord;
    onChange: (patch: Partial<DocumentRecord>) => void;
    saveUnavailable: boolean;
    template: "default" | "premium" | "premium-corporate";
    onTemplateChange: (template: "default" | "premium" | "premium-corporate") => void;
  }) => (
    <div data-testid="document-form" data-save-unavailable={saveUnavailable}>
      <button type="button" onClick={() => onTemplateChange("premium-corporate")}>
        Use premium corporate template
      </button>
      <span>{template}</span>
      <input
        aria-label="Customer name"
        value={doc.customer.name}
        onChange={(event) =>
          onChange({ customer: { ...doc.customer, name: event.currentTarget.value } })
        }
      />
      <input
        aria-label="Item description"
        value={doc.items[0]?.description ?? ""}
        onChange={(event) =>
          onChange({
            items: doc.items.map((item, index) =>
              index === 0 ? { ...item, description: event.currentTarget.value } : item,
            ),
          })
        }
      />
    </div>
  ),
}));
vi.mock("./LivePreview", () => ({
  LivePreview: () => <button type="button">Download PDF</button>,
}));
vi.mock("./EmailDialog", () => ({ EmailDialog: () => null }));
vi.mock("./ExistingDataDialog", () => ({ ExistingDataDialog: () => null }));
vi.mock("./ExtractionDialog", () => ({ ExtractionDialog: () => null }));

afterEach(() => {
  mocks.documents.data = undefined;
  mocks.documents.isError = true;
  mocks.saveDocument.mockReset();
  mocks.saveSettings.mockReset();
});

describe("DocumentStudio", () => {
  it("allows composing and downloading a new invoice when invoice storage is unavailable", async () => {
    render(<DocumentStudio type="tax_invoice" id={undefined} />);

    expect(await screen.findByTestId("document-form")).toHaveAttribute(
      "data-save-unavailable",
      "true",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Invoice relation is unavailable.");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("allows saving a new invoice with blank optional cost prices", async () => {
    mocks.documents.data = [];
    mocks.documents.isError = false;

    render(<DocumentStudio type="tax_invoice" id={undefined} />);

    fireEvent.change(await screen.findByRole("textbox", { name: "Customer name" }), {
      target: { value: "Customer LLC" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Item description" }), {
      target: { value: "Consulting service" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(mocks.saveDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        document: expect.objectContaining({
          customer: expect.objectContaining({ name: "Customer LLC" }),
          items: [expect.not.objectContaining({ unitCost: expect.anything() })],
        }),
        manualSerial: false,
        isExisting: false,
      }),
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it("persists the selected document template in company settings", async () => {
    render(<DocumentStudio type="tax_invoice" id={undefined} />);

    fireEvent.click(await screen.findByRole("button", { name: "Use premium corporate template" }));

    expect(mocks.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ documentTemplate: "premium-corporate" }),
      expect.objectContaining({ onError: expect.any(Function) }),
    );
  });
});
