import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Copy, Download, History, Loader2, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard } from "@/components/common/ui";
import { HiddenPdfRenderer } from "@/components/documents/HiddenPdfRenderer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useAllDocuments,
  useDeleteDocument,
  useDocumentDrafts,
  useDocumentVersions,
  useImportLegacyTaxInvoices,
  useLegacyTaxInvoices,
  useSaveDocument,
  useSaveDocumentDraft,
  useSettings,
} from "@/hooks/use-data";
import { documentTotals, formatLongDate, formatMoney, todayIso } from "@/services/calc";
import { nextDocumentNumber } from "@/services/document-numbering";
import { DOC_LABELS, DOC_ROUTES, DOC_TYPES, type DocType, type DocumentRecord } from "@/types";

export const Route = createFileRoute("/history")({
  validateSearch: (search: Record<string, unknown>): { type?: DocType } => {
    const type = search["type"];
    if (type === "quotation" || type === "delivery_note" || type === "tax_invoice") {
      return { type };
    }
    return {};
  },
  head: () => ({
    meta: [
      { title: "Document History — Document Studio" },
      {
        name: "description",
        content:
          "Search, filter, reopen, download or delete saved quotations, delivery notes and tax invoices.",
      },
      { property: "og:title", content: "Document History — Document Studio" },
      {
        property: "og:description",
        content: "Search, filter, reopen, download or delete saved documents.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const { type: requestedType } = Route.useSearch();
  const navigate = useNavigate();
  const documents = useAllDocuments();
  const drafts = useDocumentDrafts();
  const settings = useSettings();
  const remove = useDeleteDocument();
  const save = useSaveDocument();
  const saveDraft = useSaveDocumentDraft();
  const legacyInvoices = useLegacyTaxInvoices();
  const importLegacy = useImportLegacyTaxInvoices();
  const [query, setQuery] = useState("");
  const [type, setType] = useState(requestedType ?? "all");
  const [invoiceStatus, setInvoiceStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [toDelete, setToDelete] = useState<DocumentRecord | null>(null);
  const [printing, setPrinting] = useState<DocumentRecord | null>(null);
  const [toDuplicate, setToDuplicate] = useState<DocumentRecord | null>(null);
  const [versionDocument, setVersionDocument] = useState<DocumentRecord | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [restoreVersionId, setRestoreVersionId] = useState<string | null>(null);
  const versions = useDocumentVersions(versionDocument?.id);
  const selectedVersion = versions.data?.find((version) => version.id === selectedVersionId);

  useEffect(() => {
    setType(requestedType ?? "all");
  }, [requestedType]);

  const q = query.trim().toLowerCase();
  const rows = (documents.data ?? []).filter(
    (d) =>
      (type === "all" || d.type === type) &&
      (d.type !== "tax_invoice" || invoiceStatus === "all" || d.status === invoiceStatus) &&
      (!q || d.number.toLowerCase().includes(q) || d.customer.name.toLowerCase().includes(q)) &&
      (!from || d.date >= from) &&
      (!to || d.date <= to),
  );

  const onPrinted = useCallback((ok: boolean) => {
    setPrinting(null);
    if (!ok) toast.error("The PDF could not be created. Please try again.");
  }, []);

  const duplicate = async () => {
    if (!toDuplicate || !settings.data) return;
    const now = new Date().toISOString();
    const [fresh, freshDrafts] = await Promise.all([documents.refetch(), drafts.refetch()]);
    const duplicateDoc: DocumentRecord = {
      ...toDuplicate,
      id: crypto.randomUUID(),
      number: nextDocumentNumber(toDuplicate.type, todayIso(), [
        ...(fresh.data ?? [])
          .filter((doc) => doc.type === toDuplicate.type)
          .map((doc) => doc.number),
        ...(freshDrafts.data ?? [])
          .filter((draft) => draft.type === toDuplicate.type)
          .map((draft) => draft.document.number),
      ]),
      date: todayIso(),
      dueDate: "",
      items: toDuplicate.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
      status: "finalized",
      createdAt: now,
      updatedAt: now,
    };
    saveDraft.mutate(
      { id: duplicateDoc.id, type: duplicateDoc.type, document: duplicateDoc, updatedAt: now },
      {
        onSuccess: () => {
          setToDuplicate(null);
          toast.success(`${toDuplicate.number} copied to a new draft.`);
          void navigate({ to: DOC_ROUTES[duplicateDoc.type], search: { id: duplicateDoc.id } });
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const restoreVersion = () => {
    if (!selectedVersion || !versionDocument) return;
    save.mutate(
      { ...selectedVersion.document, updatedAt: new Date().toISOString() },
      {
        onSuccess: () => {
          toast.success(
            `Restored version from ${new Date(selectedVersion.modifiedAt).toLocaleString()}.`,
          );
          setRestoreVersionId(null);
          setVersionDocument(null);
          setSelectedVersionId(null);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <div className="space-y-6">
      <PageTitle icon={History}>Document History</PageTitle>

      {documents.isError && (
        <p role="alert" className="text-sm text-destructive">
          {documents.error.message}
        </p>
      )}
      {!!legacyInvoices.data?.length && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">
            {legacyInvoices.data.length} tax invoice(s) are still saved in this browser. Importing
            copies them to Supabase without deleting the local originals.
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={importLegacy.isPending}
            onClick={() =>
              importLegacy.mutate(undefined, {
                onSuccess: (count) =>
                  toast.success(`${count} local tax invoice(s) copied to Supabase.`),
                onError: (error) => toast.error(error.message),
              })
            }
          >
            {importLegacy.isPending ? "Importing…" : "Import local tax invoices"}
          </Button>
        </div>
      )}

      <SectionCard>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Search invoice number or customer" htmlFor="history-search">
            <Input
              id="history-search"
              placeholder="e.g. DN-AGT-00010"
              value={query}
              maxLength={100}
              onChange={(e) => setQuery(e.target.value)}
            />
          </Field>
          <Field label="Document type" htmlFor="history-type">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger id="history-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {DOC_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {DOC_LABELS[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="From date" htmlFor="history-from">
            <Input
              id="history-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </Field>
          <Field label="To date" htmlFor="history-to">
            <Input id="history-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="Invoice status" htmlFor="history-invoice-status">
            <Select value={invoiceStatus} onValueChange={setInvoiceStatus}>
              <SelectTrigger id="history-invoice-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="finalized">Finalized</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
      </SectionCard>

      <SectionCard title={`Saved documents (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState>
            {documents.data?.length
              ? "No saved document matches these filters."
              : "Nothing has been saved yet. Documents appear here after you press Save."}
          </EmptyState>
        ) : (
          <div className="app-table-scroll overflow-x-auto">
            <table className="w-full min-w-[850px] text-sm">
              <thead className="bg-navy text-left text-navy-foreground">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Number</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Customer</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Total</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-b border-border">
                    <td className="px-3 py-2.5 font-semibold text-navy">{d.number}</td>
                    <td className="px-3 py-2.5">{DOC_LABELS[d.type]}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{formatLongDate(d.date)}</td>
                    <td className="max-w-56 truncate px-3 py-2.5">{d.customer.name}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {d.type === "delivery_note"
                        ? `${documentTotals(d).totalQty} qty`
                        : formatMoney(documentTotals(d).total, d.currency)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1.5">
                        <Button asChild variant="outline" size="sm">
                          <Link
                            to={DOC_ROUTES[d.type]}
                            search={{ id: d.id }}
                            aria-label={`Open ${d.number}`}
                          >
                            <Pencil /> Open
                          </Link>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!!printing || !settings.data}
                          onClick={() => setPrinting(d)}
                          aria-label={`Download PDF of ${d.number}`}
                        >
                          {printing?.id === d.id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Download />
                          )}{" "}
                          PDF
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setToDuplicate(d)}
                          aria-label={`Duplicate ${d.number}`}
                        >
                          <Copy /> Duplicate
                        </Button>
                        {(d.type === "quotation" || d.type === "delivery_note") && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setVersionDocument(d)}
                            aria-label={`View versions of ${d.number}`}
                          >
                            <History /> Versions
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setToDelete(d)}
                          aria-label={`Delete ${d.number}`}
                        >
                          <Trash2 /> Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {printing && settings.data && (
        <HiddenPdfRenderer
          key={printing.id}
          doc={printing}
          settings={settings.data}
          onDone={onPrinted}
        />
      )}

      <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the saved{" "}
              {toDelete ? DOC_LABELS[toDelete.type].toLowerCase() : "document"}
              {toDelete?.type === "tax_invoice"
                ? " from Supabase and Profit & Loss"
                : " from this device"}
              . It cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!toDelete) return;
                remove.mutate(toDelete, {
                  onSuccess: () => toast.success(`${toDelete.number} deleted.`),
                  onError: (error) => toast.error(error.message),
                });
                setToDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!toDuplicate} onOpenChange={(open) => !open && setToDuplicate(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Duplicate {toDuplicate?.number}?</AlertDialogTitle>
            <AlertDialogDescription>
              A new {toDuplicate ? DOC_LABELS[toDuplicate.type].toLowerCase() : "document"} will be
              created with a new number and today’s date. The original will not be changed. You can
              review it before saving.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void duplicate()} disabled={saveDraft.isPending}>
              {saveDraft.isPending ? "Preparing…" : "Create duplicate draft"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={!!versionDocument}
        onOpenChange={(open) => {
          if (!open) {
            setVersionDocument(null);
            setSelectedVersionId(null);
          }
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedVersion
                ? `Version of ${versionDocument?.number}`
                : `Version history · ${versionDocument?.number}`}
            </DialogTitle>
            <DialogDescription>
              {selectedVersion
                ? `Saved ${new Date(selectedVersion.modifiedAt).toLocaleString()}. Changed: ${selectedVersion.changes.join(", ")}.`
                : "Previous quotations and delivery notes are kept locally when edits are saved."}
            </DialogDescription>
          </DialogHeader>
          {selectedVersion ? (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-md border bg-muted/40 p-4 text-sm sm:grid-cols-2">
                <p>
                  <span className="text-muted-foreground">Number:</span>{" "}
                  {selectedVersion.document.number}
                </p>
                <p>
                  <span className="text-muted-foreground">Date:</span>{" "}
                  {formatLongDate(selectedVersion.document.date)}
                </p>
                <p>
                  <span className="text-muted-foreground">Customer:</span>{" "}
                  {selectedVersion.document.customer.name}
                </p>
                <p>
                  <span className="text-muted-foreground">PO / reference:</span>{" "}
                  {selectedVersion.document.poNumber || selectedVersion.document.reference || "—"}
                </p>
              </div>
              <div className="app-table-scroll overflow-x-auto rounded-md border">
                <table className="w-full min-w-[440px] text-sm">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Unit price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVersion.document.items.map((item) => (
                      <tr key={item.id} className="border-t">
                        <td className="px-3 py-2">
                          {item.code ? `${item.code} · ` : ""}
                          {item.description}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {item.qty} {item.uom}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {formatMoney(item.unitPrice, selectedVersion.document.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setSelectedVersionId(null)}>
                  Back to versions
                </Button>
                <Button type="button" onClick={() => setRestoreVersionId(selectedVersion.id)}>
                  <RotateCcw /> Restore this version
                </Button>
              </div>
            </div>
          ) : versions.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading version history…
            </p>
          ) : versions.isError ? (
            <p role="alert" className="py-8 text-sm text-destructive">
              {versions.error.message}
            </p>
          ) : !versions.data?.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No previous versions have been saved.
            </p>
          ) : (
            <ul className="space-y-2">
              {versions.data.map((version) => (
                <li
                  key={version.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
                >
                  <div>
                    <p className="font-medium">{new Date(version.modifiedAt).toLocaleString()}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {version.changes.join(", ")}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedVersionId(version.id)}
                  >
                    View
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!restoreVersionId}
        onOpenChange={(open) => !open && setRestoreVersionId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore this version?</AlertDialogTitle>
            <AlertDialogDescription>
              The current version will be saved in the history before restoring the selected
              quotation or delivery note.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={restoreVersion} disabled={save.isPending}>
              {save.isPending ? "Restoring…" : "Restore version"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
