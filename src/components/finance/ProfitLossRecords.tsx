import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Eye,
  FilePlus2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Field, SectionCard } from "@/components/common/ui";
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
  DialogFooter,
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
  useDeleteProfitLossRecord,
  useProfitLossInvoiceSources,
  useProfitLossRecords,
  useSaveProfitLossRecord,
  useUpdateProfitLossPaymentStatus,
} from "@/hooks/use-data";
import { calculateProfitLoss, isProfitLossRecordNewlyAdded } from "@/services/profitLossRecords";
import { clearSessionCache } from "@/services/storage/session-cache";
import { formatLongDate, formatMoney, todayIso } from "@/services/calc";
import {
  PROFIT_LOSS_PAYMENT_STATUSES,
  type ProfitLossInvoiceSource,
  type ProfitLossPaymentStatus,
  type ProfitLossRecord,
  type ProfitLossRecordDraft,
} from "@/types";

type CostDraft = {
  key: string;
  label: string;
  amount: string;
  sourceInvoiceItemId?: string | null;
};
type EditorDraft = Omit<ProfitLossRecordDraft, "invoiceAmount" | "costItems"> & {
  invoiceAmount: string;
  costItems: CostDraft[];
};

type ImportRow = {
  key: string;
  draft: ProfitLossRecordDraft;
};

const PROFIT_LOSS_IMPORT_HEADERS = [
  "Invoice Number",
  "Invoice Date",
  "Customer Name",
  "Customer TRN",
  "PO Number",
  "Invoice Amount",
  "Payment Status",
  "Cost 1 Label",
  "Cost 1 Amount",
  "Cost 2 Label",
  "Cost 2 Amount",
  "Cost 3 Label",
  "Cost 3 Amount",
];

function normalizeKey(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeInvoiceNumber(value: string) {
  return value.trim().toLocaleLowerCase();
}

function getRecordValue(record: Record<string, unknown>, ...keys: string[]) {
  const normalizedEntries = new Map(
    Object.entries(record).map(([key, value]) => [normalizeKey(key), value]),
  );
  for (const key of keys) {
    const value = normalizedEntries.get(normalizeKey(key));
    if (value !== undefined && value !== null) return String(value);
  }
  return "";
}

function parseCsvLine(line: string) {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value);
  return values;
}

function parseCsv(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
}

function parseNonNegativeNumber(value: string, label: string) {
  const amount = Number(value);
  if (!value.trim() || !Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return amount;
}

function parseImportRecord(record: Record<string, unknown>): ProfitLossRecordDraft {
  const invoiceNumber = getRecordValue(record, "Invoice Number", "invoiceNumber");
  const invoiceDate = getRecordValue(record, "Invoice Date", "invoiceDate");
  const customerName = getRecordValue(record, "Customer Name", "customerName");
  const invoiceAmountValue = getRecordValue(record, "Invoice Amount", "invoiceAmount");
  if (!invoiceNumber) throw new Error("Invoice Number is required.");
  if (!invoiceDate) throw new Error(`Invoice Date is required for ${invoiceNumber}.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
    throw new Error(`Invoice Date for ${invoiceNumber} must use YYYY-MM-DD.`);
  }
  if (!customerName) throw new Error(`Customer Name is required for ${invoiceNumber}.`);

  const statusValue = getRecordValue(record, "Payment Status", "paymentStatus").toLocaleLowerCase();
  const paymentStatus = isProfitLossPaymentStatus(statusValue) ? statusValue : "unpaid";
  const rawCosts =
    record.costItems && Array.isArray(record.costItems)
      ? record.costItems
      : [1, 2, 3].map((index) => ({
          label: getRecordValue(record, `Cost ${index} Label`, `cost${index}Label`),
          amount: getRecordValue(record, `Cost ${index} Amount`, `cost${index}Amount`),
        }));
  const costItems = rawCosts
    .filter((item) => {
      if (typeof item !== "object" || item === null) return false;
      const cost = item as Record<string, unknown>;
      return (
        getRecordValue(cost, "label") !== "" ||
        getRecordValue(cost, "amount") !== ""
      );
    })
    .map((item) => {
      const cost = item as Record<string, unknown>;
      const label = getRecordValue(cost, "label", "Cost Label");
      const amountValue = getRecordValue(cost, "amount", "Cost Amount");
      if (!label) throw new Error(`Cost Label is required for ${invoiceNumber}.`);
      return {
        label,
        amount: parseNonNegativeNumber(amountValue, `Cost amount for ${invoiceNumber}`),
      };
    });
  if (costItems.length === 0) throw new Error(`At least one cost is required for ${invoiceNumber}.`);

  return {
    paymentStatus,
    customerName,
    customerTrn: getRecordValue(record, "Customer TRN", "customerTrn"),
    invoiceNumber,
    poNumber: getRecordValue(record, "PO Number", "poNumber"),
    invoiceDate,
    invoiceAmount: parseNonNegativeNumber(
      invoiceAmountValue,
      `Invoice amount for ${invoiceNumber}`,
    ),
    linkedInvoiceId: null,
    costItems,
  };
}

function parseProfitLossImport(text: string, fileName: string) {
  const lowerName = fileName.toLocaleLowerCase();
  let records: Record<string, unknown>[];
  if (lowerName.endsWith(".json")) {
    const parsed: unknown = JSON.parse(text);
    records =
      Array.isArray(parsed)
        ? (parsed as Record<string, unknown>[])
        : typeof parsed === "object" &&
            parsed !== null &&
            "records" in parsed &&
            Array.isArray((parsed as { records?: unknown }).records)
          ? ((parsed as { records: Record<string, unknown>[] }).records)
          : [];
  } else {
    records = parseCsv(text);
  }
  if (records.length === 0) throw new Error("The import file contains no records.");
  return records.map(parseImportRecord);
}

function downloadTextFile(fileName: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadCsvTemplate() {
  const example = [
    "INV-001",
    "2026-12-28",
    "Example Customer",
    "",
    "PO-001",
    "1000",
    "unpaid",
    "Product cost",
    "800",
    "",
    "",
    "",
    "",
  ];
  downloadTextFile(
    "profit-loss-import-template.csv",
    `${PROFIT_LOSS_IMPORT_HEADERS.join(",")}\n${example.join(",")}\n`,
    "text/csv;charset=utf-8",
  );
}

function downloadJsonTemplate() {
  downloadTextFile(
    "profit-loss-import-template.json",
    JSON.stringify(
      [
        {
          invoiceNumber: "INV-001",
          invoiceDate: "2026-12-28",
          customerName: "Example Customer",
          customerTrn: "",
          poNumber: "PO-001",
          invoiceAmount: 1000,
          paymentStatus: "unpaid",
          costItems: [{ label: "Product cost", amount: 800 }],
        },
      ],
      null,
      2,
    ),
    "application/json",
  );
}

function isProfitLossPaymentStatus(value: string): value is ProfitLossPaymentStatus {
  return PROFIT_LOSS_PAYMENT_STATUSES.some((status) => status === value);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return fallback;
}

function newCostDraft(index: number): CostDraft {
  return { key: crypto.randomUUID(), label: `Cost ${index + 1}`, amount: "" };
}

function emptyDraft(source?: ProfitLossInvoiceSource): EditorDraft {
  return {
    paymentStatus: "unpaid",
    customerName: source?.customerName ?? "",
    customerTrn: source?.customerTrn ?? "",
    invoiceNumber: source?.invoiceNumber ?? "",
    poNumber: source?.poNumber ?? "",
    invoiceDate: source?.invoiceDate ?? todayIso(),
    invoiceAmount: source ? String(source.invoiceAmount) : "",
    linkedInvoiceId: source?.id ?? null,
    costItems: [newCostDraft(0), newCostDraft(1), newCostDraft(2)],
  };
}

function draftFromRecord(record: ProfitLossRecord): EditorDraft {
  return {
    id: record.id,
    paymentStatus: record.paymentStatus,
    customerName: record.customerName,
    customerTrn: record.customerTrn,
    invoiceNumber: record.invoiceNumber,
    poNumber: record.poNumber,
    invoiceDate: record.invoiceDate,
    invoiceAmount: String(record.invoiceAmount),
    linkedInvoiceId: record.linkedInvoiceId,
    costItems:
      record.costItems.length >= 3
        ? record.costItems.map((item) => ({
            key: item.id,
            label: item.label,
            amount: item.amount === 0 ? "" : String(item.amount),
            ...(item.sourceInvoiceItemId !== undefined
              ? { sourceInvoiceItemId: item.sourceInvoiceItemId }
              : {}),
          }))
        : [
            ...record.costItems.map((item) => ({
              key: item.id,
              label: item.label,
              amount: item.amount === 0 ? "" : String(item.amount),
              ...(item.sourceInvoiceItemId !== undefined
                ? { sourceInvoiceItemId: item.sourceInvoiceItemId }
                : {}),
            })),
            ...Array.from({ length: 3 - record.costItems.length }, (_, index) =>
              newCostDraft(record.costItems.length + index),
            ),
          ],
  };
}

function findRecordForSource(source: ProfitLossInvoiceSource, records: ProfitLossRecord[]) {
  return (
    records.find((record) => record.linkedInvoiceId === source.id) ??
    records.find(
      (record) =>
        !record.linkedInvoiceId &&
        record.invoiceNumber.trim().toLocaleLowerCase() ===
          source.invoiceNumber.trim().toLocaleLowerCase(),
    )
  );
}

function parseAmount(value: string, label: string) {
  if (!value.trim()) return 0;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`${label} must be a non-negative number.`);
  }
  return amount;
}

function previewAmount(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
}

export function ProfitLossRecords() {
  const queryClient = useQueryClient();
  const records = useProfitLossRecords();
  const save = useSaveProfitLossRecord();
  const updatePaymentStatus = useUpdateProfitLossPaymentStatus();
  const remove = useDeleteProfitLossRecord();
  const [editorOpen, setEditorOpen] = useState(false);
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importDuplicateNumbers, setImportDuplicateNumbers] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<EditorDraft>(() => emptyDraft());
  const [viewing, setViewing] = useState<ProfitLossRecord | null>(null);
  const [deleting, setDeleting] = useState<ProfitLossRecord | null>(null);
  const invoiceSources = useProfitLossInvoiceSources(sourcePickerOpen);

  const isImportDuplicate = (draft: ProfitLossRecordDraft) => {
    const number = normalizeInvoiceNumber(draft.invoiceNumber);
    const repeatedInFile =
      importRows.filter(
        (row) => normalizeInvoiceNumber(row.draft.invoiceNumber) === number,
      ).length > 1;
    return (
      repeatedInFile ||
      (records.data ?? []).some(
        (record) => normalizeInvoiceNumber(record.invoiceNumber) === number,
      )
    );
  };

  const handleImportFile = async (file: File) => {
    try {
      const drafts = parseProfitLossImport(await file.text(), file.name);
      const seen = new Set<string>();
      const uploadedDuplicateNumbers = new Set<string>();
      drafts.forEach((draft) => {
        const number = normalizeInvoiceNumber(draft.invoiceNumber);
        if (seen.has(number)) uploadedDuplicateNumbers.add(number);
        seen.add(number);
      });
      const existingNumbers = new Set(
        (records.data ?? []).map((record) => normalizeInvoiceNumber(record.invoiceNumber)),
      );
      const matchedExistingNumbers = new Set(
        drafts
          .map((draft) => normalizeInvoiceNumber(draft.invoiceNumber))
          .filter((number) => existingNumbers.has(number)),
      );
      setImportDuplicateNumbers(new Set([...uploadedDuplicateNumbers, ...matchedExistingNumbers]));
      setImportRows(
        drafts.map((draft) => ({
          key: crypto.randomUUID(),
          draft,
        })),
      );
    } catch (error) {
      setImportRows([]);
      setImportDuplicateNumbers(new Set());
      toast.error(getErrorMessage(error, "The import file could not be read."));
    }
  };

  const handleImportRecords = async () => {
    const rowsToImport = importRows.filter((row) => !isImportDuplicate(row.draft));
    if (rowsToImport.length === 0) {
      toast.error("No non-duplicate records are available to import.");
      return;
    }
    setImporting(true);
    try {
      for (const row of rowsToImport) await save.mutateAsync(row.draft);
      toast.success(
        `${rowsToImport.length} Profit & Loss ${rowsToImport.length === 1 ? "record" : "records"} imported.`,
      );
      setImportOpen(false);
      setImportRows([]);
    } catch (error) {
      toast.error(getErrorMessage(error, "The import could not be completed."));
    } finally {
      setImporting(false);
    }
  };

  const openNewRecord = () => {
    setDraft(emptyDraft());
    setEditorOpen(true);
  };

  const openFromInvoice = (source: ProfitLossInvoiceSource) => {
    const existing = records.data ? findRecordForSource(source, records.data) : undefined;
    const base = existing ? draftFromRecord(existing) : emptyDraft(source);
    setDraft({
      ...base,
      ...(existing ? { id: existing.id } : {}),
      customerName: source.customerName,
      customerTrn: source.customerTrn,
      invoiceNumber: source.invoiceNumber,
      poNumber: source.poNumber,
      invoiceDate: source.invoiceDate,
      invoiceAmount: String(source.invoiceAmount),
      linkedInvoiceId: source.id,
    });
    setSourcePickerOpen(false);
    setEditorOpen(true);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const enteredCosts = draft.costItems.filter((item) => item.amount.trim() !== "");
      if (enteredCosts.length === 0) {
        throw new Error("Enter at least one cost amount.");
      }
      const record: ProfitLossRecordDraft = {
        ...draft,
        invoiceAmount: parseAmount(draft.invoiceAmount, "Invoice amount"),
        costItems: enteredCosts.map((item) => ({
          label: item.label.trim(),
          amount: parseAmount(item.amount, item.label || "Cost"),
          ...(item.sourceInvoiceItemId !== undefined
            ? { sourceInvoiceItemId: item.sourceInvoiceItemId }
            : {}),
        })),
      };
      save.mutate(record, {
        onSuccess: () => {
          toast.success(draft.id ? "Profit & Loss record updated." : "Profit & Loss record saved.");
          setEditorOpen(false);
        },
        onError: (error) => toast.error(getErrorMessage(error, "The record could not be saved.")),
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "Check the entered amounts."));
    }
  };

  const handlePaymentStatusChange = (
    record: ProfitLossRecord,
    paymentStatus: ProfitLossPaymentStatus,
  ) => {
    updatePaymentStatus.mutate(
      { record, status: paymentStatus },
      {
        onError: (error) =>
          toast.error(getErrorMessage(error, "The payment status could not be updated.")),
      },
    );
  };

  const refreshRecords = async () => {
    try {
      await Promise.all([clearSessionCache("profit-loss"), clearSessionCache("financials")]);
      const result = await records.refetch();
      if (result.error) throw result.error;
      await queryClient.invalidateQueries({ queryKey: ["financials"] });
      toast.success("Profit & Loss records refreshed.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Profit & Loss records could not be refreshed."));
    }
  };

  const calculated = calculateProfitLoss(
    previewAmount(draft.invoiceAmount),
    draft.costItems.map((item) => previewAmount(item.amount)),
  );
  return (
    <>
      <SectionCard
        title="Internal Profit & Loss Records"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshRecords()}
              disabled={records.isFetching}
            >
              <RefreshCw className={records.isFetching ? "animate-spin" : ""} />
              Refresh
            </Button>
            <Button type="button" onClick={openNewRecord}>
              <Plus /> Add Record
            </Button>
            <Button type="button" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload /> Import
            </Button>
            <Button type="button" variant="outline" onClick={() => setSourcePickerOpen(true)}>
              <FilePlus2 /> From Saved Invoice
            </Button>
          </div>
        }
      >
        <p className="mb-4 text-sm text-muted-foreground">
          Internal finance data only. Cost entries, cost VAT, profit and margin are not included in
          Tax Invoice, Quotation, Delivery Note, or customer-facing PDFs.
        </p>

        {records.isPending ? (
          <p className="text-sm text-muted-foreground">Loading company Profit & Loss records…</p>
        ) : records.isError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {records.error.message}
            </p>
            <Button type="button" variant="outline" onClick={() => void records.refetch()}>
              Try again
            </Button>
          </div>
        ) : records.data.length === 0 ? (
          <EmptyState>No internal Profit & Loss records yet.</EmptyState>
        ) : (
          <div className="app-table-scroll overflow-x-auto">
            <table className="w-full min-w-[1160px] text-sm">
              <thead className="bg-navy text-left text-navy-foreground">
                <tr>
                  {[
                    "Invoice",
                    "Status",
                    "Date",
                    "Customer",
                    "PO No.",
                    "Invoice Amount",
                    "Cost Subtotal",
                    "VAT 5%",
                    "Total Cost",
                    "Profit / Loss",
                    "Margin",
                    "Actions",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className={`px-3 py-2.5 font-semibold ${heading === "Actions" ? "" : "whitespace-nowrap"}`}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.data.map((record) => (
                  <tr
                    key={record.id}
                    className="border-b border-border transition-colors hover:bg-muted/30"
                  >
                    <td className="px-3 py-2.5 font-semibold text-navy">
                      <div className="flex items-center gap-2">
                        <span>{record.invoiceNumber}</span>
                        {importDuplicateNumbers.has(normalizeInvoiceNumber(record.invoiceNumber)) && (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-3 text-amber-700">
                            Duplicate
                          </span>
                        )}
                        {isProfitLossRecordNewlyAdded(record.newlyAddedAt) && (
                          <span
                            aria-label="Newly added"
                            title="Added within the last 7 days"
                            className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-3 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
                          >
                            New
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Select
                        value={record.paymentStatus}
                        onValueChange={(value) => {
                          if (isProfitLossPaymentStatus(value))
                            handlePaymentStatusChange(record, value);
                        }}
                        disabled={updatePaymentStatus.isPending}
                      >
                        <SelectTrigger
                          className={`h-9 min-w-[136px] rounded-lg border font-semibold shadow-sm transition-colors ${
                            record.paymentStatus === "paid"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 focus-visible:ring-emerald-500/30 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-200 dark:hover:bg-emerald-400/20"
                              : record.paymentStatus === "processing"
                                ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 focus-visible:ring-amber-500/30 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100 dark:hover:bg-amber-400/20"
                                : "border-rose-300 bg-rose-50 text-rose-950 hover:bg-rose-100 focus-visible:ring-rose-500/30 dark:border-rose-400/40 dark:bg-rose-400/10 dark:text-rose-100 dark:hover:bg-rose-400/20"
                          }`}
                          aria-label={`Payment status for ${record.invoiceNumber}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="paid">Paid</SelectItem>
                          <SelectItem value="unpaid">Unpaid</SelectItem>
                          <SelectItem value="processing">Processing</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {formatLongDate(record.invoiceDate)}
                    </td>
                    <td className="max-w-48 truncate px-3 py-2.5">{record.customerName}</td>
                    <td className="px-3 py-2.5">{record.poNumber || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatMoney(record.invoiceAmount, "AED")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatMoney(record.costSubtotal, "AED")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatMoney(record.costVat, "AED")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {formatMoney(record.totalCost, "AED")}
                    </td>
                    <td
                      className={`whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
                        record.profitLoss < 0 ? "text-destructive" : "text-success"
                      }`}
                    >
                      {formatMoney(record.profitLoss, "AED")}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {record.marginPercentage.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`View ${record.invoiceNumber}`}
                          onClick={() => setViewing(record)}
                        >
                          <Eye />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Edit ${record.invoiceNumber}`}
                          onClick={() => {
                            setDraft(draftFromRecord(record));
                            setEditorOpen(true);
                          }}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${record.invoiceNumber}`}
                          onClick={() => setDeleting(record)}
                        >
                          <Trash2 className="text-destructive" />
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

      <Dialog
        open={importOpen}
        onOpenChange={(open) => {
          setImportOpen(open);
          if (!open) setImportRows([]);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Import Profit & Loss records</DialogTitle>
            <DialogDescription>
              Download a template, add your records, then upload CSV or JSON. Duplicate invoice
              numbers are identified and are not imported.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={downloadCsvTemplate}>
              <Download /> CSV Template
            </Button>
            <Button type="button" variant="outline" onClick={downloadJsonTemplate}>
              <Download /> JSON Template
            </Button>
          </div>

          <div className="space-y-2">
            <Field label="Import file" htmlFor="profit-loss-import-file">
              <Input
                id="profit-loss-import-file"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                disabled={importing}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleImportFile(file);
                }}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              CSV or JSON only. Payment status can be paid, unpaid, or processing.
            </p>
          </div>

          {importRows.length > 0 && (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="px-3 py-2">Invoice</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2">Costs</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {importRows.map((row) => {
                    const duplicate = isImportDuplicate(row.draft);
                    return (
                      <tr key={row.key} className="border-t border-border">
                        <td className="px-3 py-2 font-semibold">{row.draft.invoiceNumber}</td>
                        <td className="px-3 py-2">{row.draft.customerName}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{row.draft.invoiceDate}</td>
                        <td className="px-3 py-2 text-right">
                          {formatMoney(row.draft.invoiceAmount, "AED")}
                        </td>
                        <td className="max-w-64 truncate px-3 py-2">
                          {row.draft.costItems.map((cost) => cost.label).join(", ")}
                        </td>
                        <td className="px-3 py-2">
                          {duplicate ? (
                            <span className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                              Duplicate
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">Ready</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setImportRows((current) =>
                                current.filter((currentRow) => currentRow.key !== row.key),
                              )
                            }
                          >
                            <Trash2 /> Remove
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(false)}
              disabled={importing}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleImportRecords()}
              disabled={importing || importRows.length === 0}
            >
              {importing ? "Importing…" : "Import records"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sourcePickerOpen} onOpenChange={setSourcePickerOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Start from a saved invoice</DialogTitle>
            <DialogDescription>
              Select a finalized company invoice. Existing linked records open for editing instead
              of creating a duplicate.
            </DialogDescription>
          </DialogHeader>
          {invoiceSources.isPending ? (
            <p className="text-sm text-muted-foreground">Loading saved invoices…</p>
          ) : invoiceSources.isError ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm text-destructive">
                {invoiceSources.error.message}
              </p>
              <Button type="button" variant="outline" onClick={() => void invoiceSources.refetch()}>
                Try again
              </Button>
            </div>
          ) : invoiceSources.data.length === 0 ? (
            <EmptyState>No finalized saved invoices are available.</EmptyState>
          ) : (
            <div className="divide-y divide-border">
              {invoiceSources.data.map((source) => {
                const matchedRecord = records.data
                  ? findRecordForSource(source, records.data)
                  : undefined;
                const hasRecord = Boolean(matchedRecord);
                return (
                  <div
                    key={source.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy">
                        {source.invoiceNumber} · {source.customerName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatLongDate(source.invoiceDate)} ·{" "}
                        {formatMoney(source.invoiceAmount, "AED")}
                        {source.poNumber ? ` · PO ${source.poNumber}` : ""}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={hasRecord ? "outline" : "default"}
                      disabled={records.isPending || records.isError}
                      onClick={() => openFromInvoice(source)}
                    >
                      {hasRecord ? "Open existing record" : "Create record"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {draft.id ? "Edit Profit & Loss Record" : "Add Profit & Loss Record"}
            </DialogTitle>
            <DialogDescription>
              These finance-only values are stored separately from customer documents.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Payment Status" htmlFor="pnl-payment-status">
                <Select
                  value={draft.paymentStatus ?? "unpaid"}
                  onValueChange={(value) => {
                    if (isProfitLossPaymentStatus(value)) {
                      setDraft((current) => ({
                        ...current,
                        paymentStatus: value,
                      }));
                    }
                  }}
                >
                  <SelectTrigger id="pnl-payment-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                    <SelectItem value="processing">Processing</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Customer Name" htmlFor="pnl-customer">
                <Input
                  id="pnl-customer"
                  value={draft.customerName}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, customerName: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Customer TRN" htmlFor="pnl-customer-trn">
                <Input
                  id="pnl-customer-trn"
                  value={draft.customerTrn}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, customerTrn: event.target.value }))
                  }
                />
              </Field>
              <Field label="Invoice Number" htmlFor="pnl-invoice-number">
                <Input
                  id="pnl-invoice-number"
                  value={draft.invoiceNumber}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, invoiceNumber: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Purchase Order (PO) Number" htmlFor="pnl-po-number">
                <Input
                  id="pnl-po-number"
                  value={draft.poNumber}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, poNumber: event.target.value }))
                  }
                />
              </Field>
              <Field label="Invoice Date" htmlFor="pnl-invoice-date">
                <Input
                  id="pnl-invoice-date"
                  type="date"
                  value={draft.invoiceDate}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, invoiceDate: event.target.value }))
                  }
                  required
                />
              </Field>
              <Field label="Invoice Amount (AED)" htmlFor="pnl-invoice-amount">
                <Input
                  id="pnl-invoice-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.invoiceAmount}
                  disabled={Boolean(draft.linkedInvoiceId)}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, invoiceAmount: event.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-navy">Internal Cost Items</h3>
                  <p className="text-xs text-muted-foreground">
                    Enter at least one cost amount to save. Cost items and cost VAT never appear on
                    customer documents.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      costItems: [...current.costItems, newCostDraft(current.costItems.length)],
                    }))
                  }
                >
                  <Plus /> Add Cost
                </Button>
              </div>
              <div className="space-y-2">
                {draft.costItems.map((item, index) => (
                  <div key={item.key} className="grid grid-cols-[minmax(0,1fr)_10rem_auto] gap-2">
                    <Field label={`Cost ${index + 1} Description`} htmlFor={`${item.key}-label`}>
                      <Input
                        id={`${item.key}-label`}
                        value={item.label}
                        disabled={Boolean(item.sourceInvoiceItemId)}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            costItems: current.costItems.map((cost) =>
                              cost.key === item.key ? { ...cost, label: event.target.value } : cost,
                            ),
                          }))
                        }
                      />
                    </Field>
                    <Field label="Amount (AED)" htmlFor={`${item.key}-amount`}>
                      <Input
                        id={`${item.key}-amount`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.amount}
                        disabled={Boolean(item.sourceInvoiceItemId)}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            costItems: current.costItems.map((cost) =>
                              cost.key === item.key
                                ? { ...cost, amount: event.target.value }
                                : cost,
                            ),
                          }))
                        }
                      />
                    </Field>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="mt-6"
                      aria-label={`Remove ${item.label || `Cost ${index + 1}`}`}
                      disabled={draft.costItems.length <= 3 || Boolean(item.sourceInvoiceItemId)}
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          costItems: current.costItems.filter((cost) => cost.key !== item.key),
                        }))
                      }
                    >
                      <X />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 rounded-md border border-border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                ["Cost Subtotal", calculated.costSubtotal],
                ["VAT 5%", calculated.costVat],
                ["Total Cost", calculated.totalCost],
                ["Profit / Loss", calculated.profitLoss],
              ].map(([label, amount]) => (
                <div key={label} className="space-y-1">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
                  <p className="font-semibold text-navy">{formatMoney(Number(amount), "AED")}</p>
                </div>
              ))}
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Margin</p>
                <p className="font-semibold text-navy">{calculated.marginPercentage.toFixed(2)}%</p>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditorOpen(false)}
                disabled={save.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save Record"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Profit & Loss Record</DialogTitle>
            <DialogDescription>Internal finance record · AED</DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  ["Customer", viewing.customerName],
                  ["Customer TRN", viewing.customerTrn || "—"],
                  ["Invoice Number", viewing.invoiceNumber],
                  [
                    "Payment Status",
                    viewing.paymentStatus.charAt(0).toUpperCase() + viewing.paymentStatus.slice(1),
                  ],
                  ["PO Number", viewing.poNumber || "—"],
                  ["Invoice Date", formatLongDate(viewing.invoiceDate)],
                  ["Invoice Amount", formatMoney(viewing.invoiceAmount, "AED")],
                  ["Linked Invoice", viewing.linkedInvoiceId ? "Yes" : "Manual record"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-semibold uppercase text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-navy">{value}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <h3 className="mb-2 text-sm font-semibold text-navy">Cost Items</h3>
                <ul className="divide-y divide-border rounded-md border border-border px-3">
                  {viewing.costItems.map((item) => (
                    <li key={item.id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{item.label}</span>
                      <span>{formatMoney(item.amount, "AED")}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <dl className="grid gap-3 rounded-md bg-muted/30 p-3 sm:grid-cols-2">
                {[
                  ["Cost Subtotal", formatMoney(viewing.costSubtotal, "AED")],
                  ["VAT 5%", formatMoney(viewing.costVat, "AED")],
                  ["Total Cost", formatMoney(viewing.totalCost, "AED")],
                  ["Profit / Loss", formatMoney(viewing.profitLoss, "AED")],
                  ["Margin", `${viewing.marginPercentage.toFixed(2)}%`],
                  ["Created", new Date(viewing.createdAt).toLocaleString()],
                  ["Updated", new Date(viewing.updatedAt).toLocaleString()],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-semibold uppercase text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-navy">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this Profit & Loss record?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the internal record and its cost items. It will not delete or
              change the linked Tax Invoice.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (!deleting) return;
                remove.mutate(deleting.id, {
                  onSuccess: () => {
                    toast.success("Profit & Loss record deleted.");
                    setDeleting(null);
                  },
                  onError: (error) =>
                    toast.error(getErrorMessage(error, "The record could not be deleted.")),
                });
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
