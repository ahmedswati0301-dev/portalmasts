import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  allDocuments: {
    data: [] as DocumentRecord[] | undefined,
    isError: false,
    isFetching: false,
  },
  navigate: vi.fn(async () => undefined),
  saveDocument: vi.fn(),
  saveSettings: vi.fn(),
  saveDraft: vi.fn(),
  saveDraftAsync: vi.fn(async () => undefined),
  renderDocumentPdf: vi.fn(async () => new Blob(["pdf"], { type: "application/pdf" })),
  downloadBlob: vi.fn(),
  drafts: {
    data: [],
    refetch: vi.fn(async () => ({ data: [] })),
  },
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/hooks/use-data", () => ({
  useAllDocuments: () => mocks.allDocuments,
  useDocumentDrafts: () => mocks.drafts,
  useDocuments: () => mocks.documents,
  useRemoveDocumentDraft: () => ({ mutate: vi.fn() }),
  useSaveDocument: () => ({ mutate: mocks.saveDocument, isPending: false }),
  useSaveDocumentDraft: () => ({
    mutate: mocks.saveDraft,
    mutateAsync: mocks.saveDraftAsync,
  }),
  useSaveSettings: () => ({ mutate: mocks.saveSettings }),
  useSettings: () => ({
    data: {
      prefixes: { quotation: "QT-", delivery_note: "DN-", tax_invoice: "INV-" },
      vatPercent: 5,
      currency: "AED",
    },
  }),
}));
vi.mock("@/services/pdf/generate", () => ({
  downloadBlob: mocks.downloadBlob,
  fitDocumentToOnePage: vi.fn(),
  PAGE_WIDTH: 794,
  pdfFileName: (number: string) => `${number}.pdf`,
  renderDocumentPdf: mocks.renderDocumentPdf,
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
  LivePreview: ({
    onWhatsApp,
    pageRef,
  }: {
    onWhatsApp: () => void;
    pageRef: { current: HTMLDivElement | null };
  }) => (
    <div ref={pageRef}>
      <button type="button">Download PDF</button>
      <button type="button" onClick={onWhatsApp}>
        WhatsApp PDF
      </button>
    </div>
  ),
}));
vi.mock("./EmailDialog", () => ({ EmailDialog: () => null }));
vi.mock("./ExistingDataDialog", () => ({ ExistingDataDialog: () => null }));
vi.mock("./ExtractionDialog", () => ({ ExtractionDialog: () => null }));

afterEach(() => {
  mocks.documents.data = undefined;
  mocks.documents.isError = true;
  mocks.allDocuments.data = [];
  mocks.allDocuments.isError = false;
  mocks.allDocuments.isFetching = false;
  mocks.navigate.mockReset();
  mocks.saveDocument.mockReset();
  mocks.saveSettings.mockReset();
  mocks.saveDraft.mockReset();
  mocks.saveDraftAsync.mockReset().mockResolvedValue(undefined);
  mocks.renderDocumentPdf
    .mockReset()
    .mockResolvedValue(new Blob(["pdf"], { type: "application/pdf" }));
  mocks.downloadBlob.mockReset();
  Reflect.deleteProperty(navigator, "canShare");
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "userAgent");
  vi.restoreAllMocks();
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

  it("shares the PDF and prepared message through the native share sheet", async () => {
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: vi.fn(() => true),
    });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    mocks.documents.data = [];
    mocks.documents.isError = false;

    render(<DocumentStudio type="quotation" id={undefined} />);

    fireEvent.click(await screen.findByRole("button", { name: "WhatsApp PDF" }));

    await waitFor(() => {
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining("Quotation"),
          text: expect.stringContaining("Please find attached quotation"),
          files: [expect.objectContaining({ type: "application/pdf" })],
        }),
      );
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it("falls back to WhatsApp Web and a PDF download when native file sharing is unavailable", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mocks.documents.data = [];
    mocks.documents.isError = false;

    render(<DocumentStudio type="quotation" id={undefined} />);

    fireEvent.click(await screen.findByRole("button", { name: "WhatsApp PDF" }));

    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledWith(
        expect.any(Blob),
        expect.stringMatching(/\.pdf$/),
      );
    });
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining("https://web.whatsapp.com/send?text="),
      "_blank",
    );
  });

  it("creates a separate target draft from the current document and opens it", async () => {
    mocks.documents.data = [];
    mocks.documents.isError = false;
    mocks.allDocuments.data = [];

    render(<DocumentStudio type="quotation" id={undefined} />);

    fireEvent.change(await screen.findByRole("textbox", { name: "Customer name" }), {
      target: { value: "Customer LLC" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Item description" }), {
      target: { value: "Widget" },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Create Delivery Note" }));

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith(
        expect.objectContaining({ to: "/delivery-note", search: { id: expect.any(String) } }),
      );
    });
    expect(mocks.saveDraftAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        type: "delivery_note",
        document: expect.objectContaining({
          customer: expect.objectContaining({ name: "Customer LLC" }),
          items: [expect.objectContaining({ description: "Widget" })],
        }),
      }),
    );
    expect(mocks.saveDocument).not.toHaveBeenCalled();
  });
});
