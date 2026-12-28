import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  CircleCheck,
  CircleDashed,
  FileJson,
  FilePlus2,
  FileText,
  History,
  ImageUp,
  Loader2,
  Mail,
  Receipt,
  Save,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PageTitle } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useDocumentDrafts,
  useDocuments,
  useRemoveDocumentDraft,
  useSaveDocument,
  useSaveDocumentDraft,
  useSaveSettings,
  useSettings,
} from "@/hooks/use-data";
import { createBlankDocument, prepareDocumentCopy } from "@/services/documents";
import { updateDocumentNumberDate } from "@/services/document-numbering";
import { jsonTemplate, mapJsonToDocument } from "@/services/json-import";
import {
  mapPurchaseOrderToDocument,
  purchaseOrderPrintedTotalWarning,
} from "@/services/purchaseOrders";
import type { DocumentDraft, PurchaseOrderData } from "@/types";
import { downloadBlob, pdfFileName, renderDocumentPdf } from "@/services/pdf/generate";
import { DOC_LABELS, DOC_ROUTES, DOC_TYPES, type DocType, type DocumentRecord } from "@/types";
import { DocumentForm } from "./DocumentForm";
import { EmailDialog } from "./EmailDialog";
import { ExistingDataDialog } from "./ExistingDataDialog";
import { ExtractionDialog } from "./ExtractionDialog";
import { LivePreview } from "./LivePreview";
import { pdfFooterLabel, type DocumentTemplateStyle } from "./templates";
import { storage } from "@/services/storage";

const ICONS = { quotation: FileText, delivery_note: Truck, tax_invoice: Receipt } as const;

async function storeRecentEdit(draft: DocumentDraft) {
  await storage.recentEdits.upsert(draft);
  const recent = (await storage.recentEdits.list()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  await Promise.all(recent.slice(15).map((oldDraft) => storage.recentEdits.remove(oldDraft.id)));
}

export function DocumentStudio({ type, id }: { type: DocType; id: string | undefined }) {
  const settings = useSettings();
  const documents = useDocuments(type);
  const drafts = useDocumentDrafts();
  const saveMutation = useSaveDocument();
  const saveSettings = useSaveSettings();
  const saveDraftMutation = useSaveDocumentDraft();
  const removeDraft = useRemoveDocumentDraft();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [manualSerial, setManualSerial] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [fitOnePage, setFitOnePage] = useState(false);
  const [template, setTemplate] = useState<DocumentTemplateStyle>("default");
  const [scanOpen, setScanOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [existingOpen, setExistingOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [convertingTo, setConvertingTo] = useState<DocType | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveAction = useRef<() => void>(() => undefined);
  const printAction = useRef<() => void>(() => undefined);
  const newAction = useRef<() => void>(() => undefined);
  const draftAction = useRef<() => void>(() => undefined);
  const documentRef = useRef<DocumentRecord | null>(null);
  const dirtyRef = useRef(false);
  const persistDraftRef = useRef<(current: DocumentRecord) => void>(() => undefined);
  const label = DOC_LABELS[type];
  const invoiceStorageError = type === "tax_invoice" && documents.isError ? documents.error : null;
  const canComposeWithoutInvoiceStorage = !!invoiceStorageError && !id;

  const loadErrorMessage = (error: unknown) => {
    if (error instanceof Error) return error.message;
    if (
      error &&
      typeof error === "object" &&
      "message" in error &&
      typeof error.message === "string"
    ) {
      return error.message;
    }
    return "The document could not be loaded.";
  };

  useEffect(() => {
    const save = () => saveAction.current();
    const print = () => printAction.current();
    const startNew = () => newAction.current();
    const saveDraftLocally = () => draftAction.current();
    window.addEventListener("document-studio:save", save);
    window.addEventListener("document-studio:print", print);
    window.addEventListener("document-studio:new", startNew);
    window.addEventListener("document-studio:save-draft", saveDraftLocally);
    return () => {
      window.removeEventListener("document-studio:save", save);
      window.removeEventListener("document-studio:print", print);
      window.removeEventListener("document-studio:new", startNew);
      window.removeEventListener("document-studio:save-draft", saveDraftLocally);
    };
  }, []);

  // Load the document named in the address, or start a blank one with the next number.
  useEffect(() => {
    if (!settings.data || (!documents.data && !canComposeWithoutInvoiceStorage) || !drafts.data)
      return;
    const wanted = id ?? "new";
    if (loadedFor === wanted) return;
    const savedDocuments = documents.data ?? [];
    const found = id ? savedDocuments.find((d) => d.id === id) : undefined;
    if (id && !found && documents.isFetching) return;
    const draft = id
      ? drafts.data.find((candidate) => candidate.id === id && candidate.type === type)
      : [...drafts.data]
          .filter(
            (candidate) =>
              candidate.type === type && !savedDocuments.some((saved) => saved.id === candidate.id),
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    let recoveredDraft = false;
    if (draft && (!found || draft.updatedAt > found.updatedAt)) {
      setDoc(draft.document);
      setIsSaved(!!found);
      setAutosaveStatus("saved");
      recoveredDraft = true;
      toast.success(`Recovered your unsaved ${label.toLowerCase()} draft.`);
    } else if (found) {
      setDoc(found);
      setIsSaved(true);
      setAutosaveStatus("idle");
    } else {
      if (id) toast.error("That document is no longer saved here. A new one has been started.");
      setDoc(
        createBlankDocument(type, settings.data, [
          ...savedDocuments.map((d) => d.number),
          ...drafts.data
            .filter((candidate) => candidate.type === type)
            .map((candidate) => candidate.document.number),
        ]),
      );
      setIsSaved(false);
      setAutosaveStatus("idle");
    }
    setManualSerial(false);
    setFitOnePage(false);
    setDirty(recoveredDraft);
    setLoadedFor(wanted);
  }, [
    id,
    type,
    label,
    loadedFor,
    settings.data,
    documents.data,
    documents.isFetching,
    canComposeWithoutInvoiceStorage,
    drafts.data,
  ]);

  useEffect(() => {
    if (settings.data) setTemplate(settings.data.documentTemplate ?? "default");
  }, [settings.data]);

  const persistDraft = useCallback(
    (current: DocumentRecord) => {
      setAutosaveStatus("saving");
      const draft = {
        id: current.id,
        type: current.type,
        document: current,
        updatedAt: new Date().toISOString(),
      };
      void storeRecentEdit(draft);
      saveDraftMutation.mutate(
        draft,
        {
          onSuccess: () => setAutosaveStatus("saved"),
          onError: (error) => {
            setAutosaveStatus("idle");
            toast.error(error.message);
          },
        },
      );
    },
    [saveDraftMutation],
  );
  documentRef.current = doc;
  dirtyRef.current = dirty;
  persistDraftRef.current = persistDraft;

  useEffect(() => {
    if (!doc || !dirty) return;
    setAutosaveStatus("idle");
    const timer = window.setTimeout(() => persistDraft(doc), 650);
    return () => window.clearTimeout(timer);
  }, [doc, dirty, persistDraft]);

  useEffect(() => {
    const flushDraft = () => {
      if (dirtyRef.current && documentRef.current) {
        const current = documentRef.current;
        const draft = {
          id: current.id,
          type: current.type,
          document: current,
          updatedAt: new Date().toISOString(),
        };
        void (async () => {
          await storage.drafts.upsert(draft);
          const recent = (await storage.drafts.list()).sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt),
          );
          await Promise.all(recent.slice(15).map((oldDraft) => storage.drafts.remove(oldDraft.id)));
          await storeRecentEdit(draft);
        })();
      }
    };
    window.addEventListener("pagehide", flushDraft);
    return () => {
      window.removeEventListener("pagehide", flushDraft);
      flushDraft();
    };
  }, []);

  if ((documents.isError && !canComposeWithoutInvoiceStorage) || settings.isError) {
    const error = documents.error ?? settings.error;
    return (
      <div className="space-y-5">
        <PageTitle icon={ICONS[type]}>{label}</PageTitle>
        <p role="alert" className="text-sm text-destructive">
          {loadErrorMessage(error)}
        </p>
      </div>
    );
  }

  if (!doc || !settings.data) {
    return (
      <div className="space-y-5">
        <PageTitle icon={ICONS[type]}>{label}</PageTitle>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }
  const company = settings.data;

  const changeTemplate = (nextTemplate: DocumentTemplateStyle) => {
    setTemplate(nextTemplate);
    saveSettings.mutate(
      { ...company, documentTemplate: nextTemplate },
      {
        onError: (error) => toast.error(`Could not save the document template: ${error.message}`),
      },
    );
  };

  const change = (patch: Partial<DocumentRecord>) => {
    let updatedPatch = patch;
    if (patch.date && patch.date !== doc.date) {
      try {
        updatedPatch = {
          ...patch,
          number: updateDocumentNumberDate(doc.type, doc.number, patch.date),
        };
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "The document number could not be updated.",
        );
        return;
      }
    }
    if ("number" in updatedPatch && !("date" in updatedPatch)) setManualSerial(true);
    setDoc((current) => (current ? { ...current, ...updatedPatch } : current));
    setDirty(true);
  };

  const replace = (next: DocumentRecord) => {
    try {
      const number =
        next.date === doc.date
          ? doc.number
          : updateDocumentNumberDate(doc.type, doc.number, next.date);
      setDoc({ ...next, number });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The document number could not be updated.",
      );
      return;
    }
    setDirty(true);
  };

  const startNew = async () => {
    if (dirty) {
      persistDraft(doc);
      setConfirmNewOpen(true);
      return;
    }
    await createNewDocument();
  };

  const createNewDocument = async () => {
    const [freshDocuments, freshDrafts] = await Promise.all([
      canComposeWithoutInvoiceStorage
        ? Promise.resolve(documents.data ?? [])
        : documents.refetch().then((result) => result.data ?? []),
      drafts.refetch().then((result) => result.data ?? []),
    ]);
    setDoc(
      createBlankDocument(type, company, [
        ...freshDocuments.map((d) => d.number),
        ...freshDrafts
          .filter((candidate) => candidate.type === type)
          .map((candidate) => candidate.document.number),
      ]),
    );
    setIsSaved(false);
    setManualSerial(false);
    setFitOnePage(false);
    setDirty(false);
    setAutosaveStatus("idle");
    setLoadedFor("new");
    void navigate({ to: DOC_ROUTES[type], search: {} });
  };

  const createFromCurrentDocument = async (targetType: DocType) => {
    if (!doc || !settings.data || convertingTo) return;
    setConvertingTo(targetType);

    try {
      const { document: converted, invoiceStorageUnavailable } = await prepareDocumentCopy(
        doc,
        targetType,
        settings.data,
        (drafts.data ?? [])
          .filter((draft) => draft.type === targetType)
          .map((draft) => draft.document.number),
      );
      const timestamp = new Date().toISOString();
      if (dirty) {
        await saveDraftMutation.mutateAsync({
          id: doc.id,
          type: doc.type,
          document: doc,
          updatedAt: timestamp,
        });
      }
      await saveDraftMutation.mutateAsync({
        id: converted.id,
        type: targetType,
        document: converted,
        updatedAt: timestamp,
      });

      if (invoiceStorageUnavailable) {
        toast.warning(
          "A local invoice draft is ready, but invoice storage is unavailable. You can review it; saving will be available when storage is restored.",
        );
      } else {
        toast.success(
          `New ${DOC_LABELS[targetType]} prepared. Review it and click Save; the original document is unchanged.`,
        );
      }
      await navigate({ to: DOC_ROUTES[targetType], search: { id: converted.id } });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Could not prepare the new ${DOC_LABELS[targetType].toLowerCase()}: ${error.message}`
          : `Could not prepare the new ${DOC_LABELS[targetType].toLowerCase()}.`,
      );
    } finally {
      setConvertingTo(null);
    }
  };

  const save = () => {
    if (!doc.customer.name.trim()) {
      toast.error("Enter the customer name before saving.");
      return;
    }
    if (!doc.items.some((item) => item.description.trim() || item.code.trim())) {
      toast.error("Add at least one item with a description before saving.");
      return;
    }
    saveMutation.mutate(
      { document: doc, manualSerial, isExisting: isSaved },
      {
        onSuccess: (saved) => {
          setDoc(saved);
          setIsSaved(true);
          setManualSerial(false);
          setDirty(false);
          setAutosaveStatus("idle");
          removeDraft.mutate(saved.id);
          void storeRecentEdit({
            id: saved.id,
            type: saved.type,
            document: saved,
            updatedAt: new Date().toISOString(),
          });
          setLoadedFor(saved.id);
          void navigate({ to: DOC_ROUTES[type], search: { id: saved.id }, replace: true });
          toast.success(`${label} ${saved.number} saved.`);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const makePdf = async () => {
    const finalized = (doc.status ?? "finalized") === "finalized";
    if (doc.type === "tax_invoice" && finalized && (!isSaved || dirty)) {
      throw new Error("Save this finalized invoice before downloading or printing its PDF.");
    }
    if (!pageRef.current) throw new Error("Preview not ready");
    return renderDocumentPdf(pageRef.current, { footerLabel: pdfFooterLabel(doc) });
  };

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      downloadBlob(await makePdf(), pdfFileName(doc.number));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The PDF could not be created. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  const sharePdfOnWhatsApp = async () => {
    const filename = pdfFileName(doc.number);
    const message = `Please find attached ${label.toLowerCase()} ${doc.number}.`;
    const phone = doc.customer.phone.replace(/\D/g, "");
    const whatsappUrl = new URL("https://web.whatsapp.com/send");
    if (phone) whatsappUrl.searchParams.set("phone", phone);
    whatsappUrl.searchParams.set("text", message);
    const whatsappTab = window.open(whatsappUrl.href, "_blank");
    if (whatsappTab) whatsappTab.opener = null;

    setPdfBusy(true);
    try {
      const blob = await makePdf();
      downloadBlob(blob, filename);
      if (whatsappTab) {
        toast.success(
          "WhatsApp Web opened and the PDF downloaded. Attach the PDF in the chat to send.",
        );
      } else {
        toast.warning(
          "PDF downloaded, but your browser blocked WhatsApp Web. Allow pop-ups and try again.",
        );
      }
    } catch (error) {
      whatsappTab?.close();
      toast.error(error instanceof Error ? error.message : "The PDF could not be created. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  const openPdf = async () => {
    // Open the tab during the click; browsers block tabs opened after a wait.
    const tab = window.open("", "_blank");
    setPdfBusy(true);
    try {
      const url = URL.createObjectURL(await makePdf());
      if (tab) tab.location.href = url;
      else
        toast.error(
          "Your browser blocked the new tab. Allow pop-ups for this site, or use Download PDF.",
        );
    } catch (error) {
      tab?.close();
      toast.error(error instanceof Error ? error.message : "The PDF could not be created. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  saveAction.current = save;
  printAction.current = openPdf;
  newAction.current = startNew;
  draftAction.current = () => {
    if (dirty) persistDraft(doc);
  };

  const importJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error("That file is larger than 2 MB.");
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error(
          "That file is not valid JSON. Download the template to see the expected format.",
        );
      }
      replace(mapJsonToDocument(parsed, doc));
      toast.success("Form filled from the JSON file. Review it, then save.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The file could not be imported.");
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([JSON.stringify(jsonTemplate(doc), null, 2)], {
      type: "application/json",
    });
    downloadBlob(blob, `${type.replace("_", "-")}-template.json`);
  };

  const applyScan = (data: PurchaseOrderData) => {
    const mapped = mapPurchaseOrderToDocument(doc, data);
    replace(mapped);
    setScanOpen(false);
    const warning = purchaseOrderPrintedTotalWarning(mapped, data);
    if (warning) toast.warning(warning);
    else toast.success("Purchase order data applied. Review it, then save.");
  };

  const useExisting = (source: DocumentRecord) => {
    replace({
      ...doc,
      poNumber: source.poNumber,
      reference: source.reference,
      customer: { ...source.customer },
      deliveryLocation: source.deliveryLocation || doc.deliveryLocation,
      items: source.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
    });
    setExistingOpen(false);
    toast.success(`Copied details from ${source.number}.`);
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <PageTitle icon={ICONS[type]}>{label}</PageTitle>

        {invoiceStorageError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-semibold text-destructive">Invoice storage is unavailable</p>
              <p className="mt-1 text-muted-foreground">
                You can prepare this invoice, save a local recovery draft, and download its PDF.
                Saving to the invoice database and opening saved invoices are unavailable until
                storage is restored. {loadErrorMessage(invoiceStorageError)}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => void documents.refetch()}
              disabled={documents.isFetching}
            >
              {documents.isFetching ? <Loader2 className="animate-spin" /> : "Retry"}
            </Button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={startNew}>
            <FilePlus2 /> New
          </Button>
          {DOC_TYPES.filter((targetType) => targetType !== type).map((targetType) => (
            <Button
              key={targetType}
              type="button"
              variant="outline"
              disabled={!!convertingTo}
              onClick={() => void createFromCurrentDocument(targetType)}
            >
              {convertingTo === targetType ? (
                <Loader2 className="animate-spin" />
              ) : (
                <ArrowRightLeft />
              )}
              {convertingTo === targetType
                ? `Preparing ${DOC_LABELS[targetType]}…`
                : `Create ${DOC_LABELS[targetType]}`}
            </Button>
          ))}
          <Button type="button" variant="outline" onClick={() => setEmailOpen(true)}>
            <Mail /> Send Email
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline">
                <FileJson /> Import Data
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => jsonInput.current?.click()}>
                Upload JSON file
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={downloadTemplate}>
                Download JSON template
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" variant="outline" onClick={() => setScanOpen(true)}>
            <ImageUp /> Extract PO
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setExistingOpen(true)}
            disabled={!!invoiceStorageError}
          >
            <History /> Use Existing Data
          </Button>
          <input
            ref={jsonInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="json-input"
            onChange={(e) => {
              void importJson(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-5 py-3 shadow-card">
          <p
            className="flex min-w-0 items-center gap-2.5 text-sm text-muted-foreground"
            data-testid="save-status"
          >
            {isSaved && !dirty ? (
              <CircleCheck className="size-5 shrink-0 text-success" />
            ) : (
              <CircleDashed className="size-5 shrink-0 text-primary" />
            )}
            {autosaveStatus === "saving"
              ? "Saving local recovery draft…"
              : autosaveStatus === "saved" && dirty
                ? `Draft saved locally · ${doc.number}`
                : !isSaved
                  ? "Not saved yet — the serial number is confirmed when you save."
                  : dirty
                    ? `${doc.number} has changes that are not saved.`
                    : `Saved as ${doc.number}.`}
          </p>
          <Button
            type="button"
            onClick={save}
            disabled={saveMutation.isPending || !!invoiceStorageError}
          >
            {saveMutation.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
        </div>

        <DocumentForm
          key={doc.id}
          doc={doc}
          isSaved={isSaved}
          saveUnavailable={!!invoiceStorageError}
          fitOnePage={fitOnePage}
          existingNumbers={[
            ...(documents.data ?? [])
              .filter((document) => document.id !== doc.id)
              .map((document) => document.number),
            ...(drafts.data ?? [])
              .filter(
                (draft) => draft.type === type && draft.document.id !== doc.id,
              )
              .map((draft) => draft.document.number),
          ]}
          onChange={change}
          onFitOnePageChange={setFitOnePage}
          template={template}
          onTemplateChange={changeTemplate}
          onManualSerialChange={() => setManualSerial(true)}
        />
      </div>

      <LivePreview
        doc={doc}
        settings={company}
        template={template}
        pageRef={pageRef}
        fitOnePage={fitOnePage}
        busy={pdfBusy}
        onOpen={openPdf}
        onDownload={downloadPdf}
        onWhatsApp={sharePdfOnWhatsApp}
      />

      <ExtractionDialog
        open={scanOpen}
        type={type}
        settings={company}
        onApply={applyScan}
        onClose={() => setScanOpen(false)}
      />
      <EmailDialog
        open={emailOpen}
        doc={doc}
        settings={company}
        busy={pdfBusy}
        onDownload={downloadPdf}
        onClose={() => setEmailOpen(false)}
      />
      <ExistingDataDialog
        open={existingOpen}
        currentId={doc.id}
        onPick={useExisting}
        onClose={() => setExistingOpen(false)}
      />
      <AlertDialog open={confirmNewOpen} onOpenChange={setConfirmNewOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new {label.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your current changes are saved as a local recovery draft. Continue to a new document?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmNewOpen(false);
                void createNewDocument();
              }}
            >
              Start new
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
