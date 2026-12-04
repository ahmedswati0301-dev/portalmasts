import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DocumentStudio } from "./DocumentStudio";

const mocks = vi.hoisted(() => ({
  documents: {
    data: undefined,
    isError: true,
    error: { message: "Invoice relation is unavailable." },
    isFetching: false,
    refetch: vi.fn(async () => ({ data: [] })),
  },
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
  useSaveDocument: () => ({ mutate: vi.fn(), isPending: false }),
  useSaveDocumentDraft: () => ({ mutate: vi.fn() }),
  useSettings: () => ({
    data: {
      prefixes: { quotation: "QT-", delivery_note: "DN-", tax_invoice: "INV-" },
      vatPercent: 5,
      currency: "AED",
    },
  }),
}));
vi.mock("./DocumentForm", () => ({
  DocumentForm: ({ saveUnavailable }: { saveUnavailable: boolean }) => (
    <div data-testid="document-form" data-save-unavailable={saveUnavailable} />
  ),
}));
vi.mock("./LivePreview", () => ({
  LivePreview: () => <button type="button">Download PDF</button>,
}));
vi.mock("./EmailDialog", () => ({ EmailDialog: () => null }));
vi.mock("./ExistingDataDialog", () => ({ ExistingDataDialog: () => null }));
vi.mock("./ExtractionDialog", () => ({ ExtractionDialog: () => null }));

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
});
