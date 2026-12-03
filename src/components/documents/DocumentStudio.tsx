import { useNavigate } from "@tanstack/react-router";
import {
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
  useSettings,
} from "@/hooks/use-data";
import { createBlankDocument } from "@/services/documents";
import { EXTRACTION_ACCEPT, type ExtractedFields } from "@/services/extraction";
import { applyExtraction } from "@/services/extraction/apply";
import { jsonTemplate, mapJsonToDocument } from "@/services/json-import";
import { downloadBlob, pdfFileName, renderDocumentPdf } from "@/services/pdf/generate";
import { DOC_LABELS, DOC_ROUTES, type DocType, type DocumentRecord } from "@/types";
import { DocumentForm } from "./DocumentForm";
import { EmailDialog } from "./EmailDialog";
import { ExistingDataDialog } from "./ExistingDataDialog";
import { ExtractionDialog } from "./ExtractionDialog";
import { LivePreview } from "./LivePreview";
import { pdfFooterLabel } from "./templates";

const ICONS = { quotation: FileText, delivery_note: Truck, tax_invoice: Receipt } as const;

export function DocumentStudio({ type, id }: { type: DocType; id: string | undefined }) {
  const settings = useSettings();
  const documents = useDocuments(type);
  const drafts = useDocumentDrafts();
  const saveMutation = useSaveDocument();
  const saveDraft = useSaveDocumentDraft();
  const removeDraft = useRemoveDocumentDraft();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);
  const scanInput = useRef<HTMLInputElement>(null);

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [existingOpen, setExistingOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveAction = useRef<() => void>(() => undefined);
  const printAction = useRef<() => void>(() => undefined);
  const label = DOC_LABELS[type];

  useEffect(() => {
    const save = () => saveAction.current();
    const print = () => printAction.current();
    window.addEventListener("document-studio:save", save);
    window.addEventListener("document-studio:print", print);
    return () => {
      window.removeEventListener("document-studio:save", save);
      window.removeEventListener("document-studio:print", print);
    };
  }, []);

  // Load the document named in the address, or start a blank one with the next number.
  useEffect(() => {
    if (!settings.data || !documents.data || !drafts.data) return;
    const wanted = id ?? "new";
    if (loadedFor === wanted) return;
    const found = id ? documents.data.find((d) => d.id === id) : undefined;
    if (id && !found && documents.isFetching) return;
    const draft = id
      ? drafts.data.find((candidate) => candidate.id === id && candidate.type === type)
      : [...drafts.data]
          .filter(
            (candidate) =>
              candidate.type === type &&
              !documents.data?.some((saved) => saved.id === candidate.id),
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
        createBlankDocument(
          type,
          settings.data,
          documents.data.map((d) => d.number),
        ),
      );
      setIsSaved(false);
      setAutosaveStatus("idle");
    }
    setDirty(recoveredDraft);
    setLoadedFor(wanted);
  }, [id, type, label, loadedFor, settings.data, documents.data, documents.isFetching, drafts.data]);

  const persistDraft = useCallback(
    (current: DocumentRecord) => {
      setAutosaveStatus("saving");
      saveDraft.mutate(
        {
          id: current.id,
          type: current.type,
          document: current,
          updatedAt: new Date().toISOString(),
        },
        {
          onSuccess: () => setAutosaveStatus("saved"),
          onError: (error) => {
            setAutosaveStatus("idle");
            toast.error(error.message);
          },
        },
      );
    },
    [saveDraft.mutate],
  );

  useEffect(() => {
    if (!doc || !dirty) return;
    setAutosaveStatus("idle");
    const timer = window.setTimeout(() => persistDraft(doc), 650);
    return () => window.clearTimeout(timer);
  }, [doc, dirty, persistDraft]);

  if (documents.isError || settings.isError) {
    const error = documents.error ?? settings.error;
    return (
      <div className="space-y-5">
        <PageTitle icon={ICONS[type]}>{label}</PageTitle>
        <p role="alert" className="text-sm text-destructive">
          {error instanceof Error ? error.message : "The document could not be loaded."}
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

  const change = (patch: Partial<DocumentRecord>) => {
    setDoc((current) => (current ? { ...current, ...patch } : current));
    setDirty(true);
  };

  const replace = (next: DocumentRecord) => {
    setDoc(next);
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
    const fresh = await documents.refetch();
    setDoc(
      createBlankDocument(
        type,
        company,
        (fresh.data ?? []).map((d) => d.number),
      ),
    );
    setIsSaved(false);
    setDirty(false);
    setAutosaveStatus("idle");
    setLoadedFor("new");
    void navigate({ to: DOC_ROUTES[type], search: {} });
  };

  const save = () => {
    if (!doc.customer.name.trim()) {
      toast.error("Enter the customer name before saving.");
      return;
    }
    if (
      type === "tax_invoice" &&
      !isSaved &&
      doc.items.some((item) => item.unitCost === null || item.unitCost === undefined)
    ) {
      toast.error("Enter a cost price for every invoice item, or enter 0 when there is no cost.");
      return;
    }
    if (!doc.items.some((item) => item.description.trim() || item.code.trim())) {
      toast.error("Add at least one item with a description before saving.");
      return;
    }
    saveMutation.mutate(doc, {
      onSuccess: (saved) => {
        setDoc(saved);
        setIsSaved(true);
        setDirty(false);
        setAutosaveStatus("idle");
        removeDraft.mutate(saved.id);
        setLoadedFor(saved.id);
        void navigate({ to: DOC_ROUTES[type], search: { id: saved.id }, replace: true });
        toast.success(`${label} ${saved.number} saved.`);
      },
      onError: (error) => toast.error(error.message),
    });
  };

  const makePdf = async () => {
    if (!pageRef.current) throw new Error("Preview not ready");
    return renderDocumentPdf(pageRef.current, { footerLabel: pdfFooterLabel(doc) });
  };

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      downloadBlob(await makePdf(), pdfFileName(doc.number));
    } catch {
      toast.error("The PDF could not be created. Please try again.");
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
    } catch {
      tab?.close();
      toast.error("The PDF could not be created. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  saveAction.current = save;
  printAction.current = openPdf;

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

  const applyScan = (fields: ExtractedFields) => {
    replace(applyExtraction(doc, fields, { keepNumber: true }));
    setScanFile(null);
    toast.success("Form filled from the file. Review it, then save.");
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

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={startNew}>
            <FilePlus2 /> New
          </Button>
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
          <Button type="button" variant="outline" onClick={() => scanInput.current?.click()}>
            <ImageUp /> Import Data from Image
          </Button>
          <Button type="button" variant="outline" onClick={() => setExistingOpen(true)}>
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
          <input
            ref={scanInput}
            type="file"
            accept={EXTRACTION_ACCEPT}
            className="hidden"
            data-testid="scan-input"
            onChange={(e) => {
              setScanFile(e.target.files?.[0] ?? null);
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
          <Button type="button" onClick={save} disabled={saveMutation.isPending}>
            {saveMutation.isPending ? <Loader2 className="animate-spin" /> : <Save />} Save
          </Button>
        </div>

        <DocumentForm doc={doc} isSaved={isSaved} onChange={change} />
      </div>

      <LivePreview
        doc={doc}
        settings={company}
        pageRef={pageRef}
        busy={pdfBusy}
        onOpen={openPdf}
        onDownload={downloadPdf}
      />

      <ExtractionDialog
        file={scanFile}
        settings={company}
        onApply={applyScan}
        onClose={() => setScanFile(null)}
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
