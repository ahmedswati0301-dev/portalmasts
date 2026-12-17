import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Badge } from "@/components/ui/badge";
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
  useDeleteGrnInvoiceRecord,
  useGrnInvoiceTracker,
  useImportGrnInvoiceRecords,
  useSaveGrnInvoiceRecord,
} from "@/hooks/use-data";
import { downloadBlob } from "@/services/pdf/generate";
import {
  buildGrnInvoiceWorkbook,
  currentGrnInvoiceStage,
  enforceGrnInvoiceWorkflow,
  parseGrnInvoiceWorkbook,
} from "@/services/grn-invoice-tracker";
import {
  GRN_DELIVERY_STATUSES,
  GRN_INVOICE_SUBMISSION_STATUSES,
  GRN_PAYMENT_STATUSES,
  GRN_STATUSES,
  type GrnDeliveryStatus,
  type GrnInvoiceRecord,
  type GrnInvoiceSubmissionStatus,
  type GrnPaymentStatus,
  type GrnStatus,
} from "@/types";

export const Route = createFileRoute("/grn&invoicesupdated")({
  head: () => ({
    meta: [
      { title: "GRN & Invoices — Document Studio" },
      {
        name: "description",
        content: "Track purchase orders from delivery and GRN through invoice submission and payment.",
      },
    ],
  }),
  component: GrnInvoiceTrackerPage,
});

type StageFilter =
  | "All stages"
  | "Awaiting Delivery"
  | "Awaiting GRN"
  | "Awaiting Invoice"
  | "Awaiting Payment"
  | "Completed";

const EMPTY_RECORDS: GrnInvoiceRecord[] = [];
const WORKFLOW_STAGES = [
  "Awaiting Delivery",
  "Awaiting GRN",
  "Awaiting Invoice",
  "Awaiting Payment",
  "Completed",
] as const;
const PAYMENT_COLORS: Record<GrnPaymentStatus, string> = {
  "Not Started": "#94A3B8",
  Submitted: "#3B82F6",
  Invoiced: "#F59E0B",
  Approved: "#8B5CF6",
  Paid: "#10B981",
};

const emptyRecord = (): GrnInvoiceRecord => {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    poNumber: "",
    poValue: 0,
    deliveryStatus: "Pending",
    grnStatus: "Waiting for GRN",
    grnNumber: "",
    invoiceSubmission: "Not Submitted",
    invoiceNumber: "",
    invoiceDate: "",
    paymentStatus: "Not Started",
    expectedPaymentDate: "",
    createdAt: now,
    updatedAt: now,
  };
};

const amountFormatter = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  maximumFractionDigits: 2,
});

function displayDate(value: string) {
  if (!value) return "—";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

function StatusBadge({ children }: { children: string }) {
  const tone =
    children === "Delivered" ||
    children === "GRN Updated" ||
    children === "Submitted" ||
    children === "Approved" ||
    children === "Paid"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : children === "Invoiced"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : "border-slate-200 bg-slate-50 text-slate-600";
  return (
    <Badge variant="outline" className={`whitespace-nowrap font-medium ${tone}`}>
      {children}
    </Badge>
  );
}

function StageBadge({ stage }: { stage: string }) {
  const tone =
    stage === "Completed"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : stage === "Awaiting Payment"
        ? "border-blue-200 bg-blue-50 text-blue-800"
        : "border-amber-200 bg-amber-50 text-amber-800";
  return (
    <Badge variant="outline" className={`whitespace-nowrap font-medium ${tone}`}>
      {stage}
    </Badge>
  );
}

function GrnInvoiceTrackerPage() {
  const tracker = useGrnInvoiceTracker();
  const saveRecord = useSaveGrnInvoiceRecord();
  const importRecords = useImportGrnInvoiceRecords();
  const deleteRecord = useDeleteGrnInvoiceRecord();
  const fileInput = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>("All stages");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GrnInvoiceRecord | null>(null);
  const records = tracker.data ?? EMPTY_RECORDS;
  const canSubmitInvoice = editingRecord?.grnStatus === "GRN Updated";
  const canUpdatePayment = canSubmitInvoice && editingRecord?.invoiceSubmission === "Submitted";

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery =
        !query ||
        [record.poNumber, record.grnNumber, record.invoiceNumber].some((value) =>
          value.toLowerCase().includes(query),
        );
      const matchesStage =
        stageFilter === "All stages" || currentGrnInvoiceStage(record) === stageFilter;
      return matchesQuery && matchesStage;
    });
  }, [records, search, stageFilter]);

  const openEditor = (record?: GrnInvoiceRecord) => {
    setEditingRecord(record ? { ...record } : emptyRecord());
    setEditorOpen(true);
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingRecord?.poNumber.trim()) {
      toast.error("Enter a PO number.");
      return;
    }
    if (!Number.isFinite(editingRecord.poValue) || editingRecord.poValue < 0) {
      toast.error("PO value must be a non-negative number.");
      return;
    }
    const duplicate = records.find(
      (record) =>
        record.id !== editingRecord.id &&
        record.poNumber.trim().toLowerCase() === editingRecord.poNumber.trim().toLowerCase(),
    );
    if (duplicate) {
      toast.error("A record with this PO number already exists.");
      return;
    }
    try {
      await saveRecord.mutateAsync({
        ...enforceGrnInvoiceWorkflow(editingRecord),
        poNumber: editingRecord.poNumber.trim(),
        updatedAt: new Date().toISOString(),
      });
      setEditorOpen(false);
      toast.success("PO tracker record saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this PO record.");
    }
  };

  const downloadWorkbook = async (template = false) => {
    try {
      const blob = await buildGrnInvoiceWorkbook(template ? [] : records);
      downloadBlob(
        blob,
        template ? "grn-invoice-tracker-template.xlsx" : "grn-invoice-tracker.xlsx",
      );
      toast.success(template ? "Excel template downloaded." : "PO tracker exported.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the Excel file.");
    }
  };

  const importWorkbook = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await parseGrnInvoiceWorkbook(await file.arrayBuffer());
      if (!imported.length) {
        toast.error("No PO records were found in this workbook.");
        return;
      }
      const currentByPo = new Map(
        records.map((record) => [record.poNumber.trim().toLowerCase(), record]),
      );
      const importedByPo = new Map<string, GrnInvoiceRecord>();
      for (const rawRecord of imported) {
        const record = enforceGrnInvoiceWorkflow(rawRecord);
        const key = record.poNumber.trim().toLowerCase();
        const existing = importedByPo.get(key) ?? currentByPo.get(key);
        importedByPo.set(key, {
          ...record,
          id: existing?.id ?? record.id,
          createdAt: existing?.createdAt ?? record.createdAt,
        });
      }
      const count = await importRecords.mutateAsync([...importedByPo.values()]);
      toast.success(`${count} PO record${count === 1 ? "" : "s"} imported or updated.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import this Excel file.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const remove = async (record: GrnInvoiceRecord) => {
    if (!window.confirm(`Delete PO ${record.poNumber} from the tracker?`)) return;
    try {
      await deleteRecord.mutateAsync(record.id);
      toast.success("PO tracker record deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete this PO record.");
    }
  };

  const awaitingGrn = records.filter((record) => currentGrnInvoiceStage(record) === "Awaiting GRN").length;
  const awaitingInvoice = records.filter(
    (record) => currentGrnInvoiceStage(record) === "Awaiting Invoice",
  ).length;
  const awaitingPayment = records.filter(
    (record) => currentGrnInvoiceStage(record) === "Awaiting Payment",
  ).length;
  const stageChartData = WORKFLOW_STAGES.map((stage) => ({
    stage,
    count: records.filter((record) => currentGrnInvoiceStage(record) === stage).length,
  }));
  const paymentChartData = GRN_PAYMENT_STATUSES.map((status) => ({
    name: status,
    value: records.filter((record) => record.paymentStatus === status).length,
  })).filter((status) => status.value > 0);

  return (
    <div className="space-y-6">
      <PageTitle icon={ClipboardList}>GRN & Invoices</PageTitle>
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE6F2] bg-gradient-to-r from-[#F5F8FC] to-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <p className="font-semibold text-navy">PO status tracker</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Follow each order from confirmation to delivery, GRN, invoice and payment.
          </p>
          <p className="mt-2 text-xs font-semibold tracking-wide text-[#46617F]">
            PO CONFIRMED <span className="px-1 text-primary">›</span> DELIVERY{" "}
            <span className="px-1 text-primary">›</span> GRN{" "}
            <span className="px-1 text-primary">›</span> INVOICE{" "}
            <span className="px-1 text-primary">›</span> PAYMENT
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            aria-label="Choose an Excel workbook to import"
            onChange={(event) => void importWorkbook(event.currentTarget.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            disabled={importRecords.isPending}
          >
            <ArrowUpFromLine /> Import Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void downloadWorkbook()}
            disabled={!records.length}
          >
            <ArrowDownToLine /> Export Excel
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => void downloadWorkbook(true)}
            aria-label="Download a blank Excel template"
          >
            <Download /> Template
          </Button>
          <Button type="button" onClick={() => openEditor()}>
            <Plus /> Add PO
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total POs" value={String(records.length)} />
        <StatCard label="Awaiting GRN" value={String(awaitingGrn)} />
        <StatCard label="Awaiting Invoice" value={String(awaitingInvoice)} />
        <StatCard label="Awaiting Payment" value={String(awaitingPayment)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="POs by current stage" className="rounded-xl">
          {records.length ? (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageChartData} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="stage"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={54}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={34} />
                  <Tooltip formatter={(value) => [`${value} POs`, "Orders"]} />
                  <Bar dataKey="count" name="POs" fill="#24558A" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState>Add or import PO records to see stage distribution.</EmptyState>
          )}
        </SectionCard>
        <SectionCard title="Payment status" className="rounded-xl">
          {records.length ? (
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={66}
                    outerRadius={96}
                    paddingAngle={3}
                  >
                    {paymentChartData.map((entry) => (
                      <Cell key={entry.name} fill={PAYMENT_COLORS[entry.name]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value} POs`, "Records"]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="-mt-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs">
                {GRN_PAYMENT_STATUSES.map((status) => {
                  const count = records.filter((record) => record.paymentStatus === status).length;
                  return (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: PAYMENT_COLORS[status] }}
                      />
                      {status}: {count}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : (
            <EmptyState>Add or import PO records to see payment status.</EmptyState>
          )}
        </SectionCard>
      </div>

      {tracker.isError && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {tracker.error.message}
        </p>
      )}

      <SectionCard
        title="Purchase order register"
        actions={
          <span className="text-xs font-medium text-muted-foreground">
            {filteredRecords.length} of {records.length} records
          </span>
        }
        className="overflow-hidden rounded-xl"
      >
        <p className="mb-4 text-xs text-muted-foreground">
          Select <span className="font-semibold text-foreground">Update</span> on any PO to change
          its delivery, GRN, invoice submission or payment status.
        </p>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Search PO, GRN or invoice number" htmlFor="grn-search" className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="grn-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="e.g. PO6311-002869"
                className="pl-9"
              />
            </div>
          </Field>
          <Field label="Current stage" htmlFor="grn-stage-filter" className="sm:w-56">
            <select
              id="grn-stage-filter"
              value={stageFilter}
              onChange={(event) => setStageFilter(event.target.value as StageFilter)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {[
                "All stages",
                "Awaiting Delivery",
                "Awaiting GRN",
                "Awaiting Invoice",
                "Awaiting Payment",
                "Completed",
              ].map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {tracker.isLoading ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading PO records…</p>
        ) : filteredRecords.length ? (
          <div className="-mx-5 overflow-x-auto px-5">
            <table className="w-full min-w-[1500px] border-collapse text-sm">
              <thead>
                <tr className="text-white">
                  <th className="bg-[#24558A] px-3 py-3 text-left font-semibold">S No</th>
                  <th className="bg-[#24558A] px-3 py-3 text-left font-semibold">PO Number</th>
                  <th className="bg-[#24558A] px-3 py-3 text-right font-semibold">PO Value (PKR)</th>
                  <th className="bg-[#24558A] px-3 py-3 text-left font-semibold">Current Stage</th>
                  <th className="bg-[#08775E] px-3 py-3 text-left font-semibold">Delivery</th>
                  <th className="bg-[#94360F] px-3 py-3 text-left font-semibold">GRN Status</th>
                  <th className="bg-[#94360F] px-3 py-3 text-left font-semibold">GRN Number</th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">Invoice Submission</th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">Invoice Number</th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">Invoice Date</th>
                  <th className="bg-[#0A713F] px-3 py-3 text-left font-semibold">Payment</th>
                  <th className="bg-[#0A713F] px-3 py-3 text-left font-semibold">Expected Payment</th>
                  <th className="bg-[#203A66] px-3 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record, index) => (
                  <tr key={record.id} className="border-b border-border/80 hover:bg-muted/40">
                    <td className="px-3 py-3 text-muted-foreground">{index + 1}</td>
                    <td className="px-3 py-3 font-semibold text-navy">{record.poNumber}</td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">
                      {amountFormatter.format(record.poValue)}
                    </td>
                    <td className="px-3 py-3">
                      <StageBadge stage={currentGrnInvoiceStage(record)} />
                    </td>
                    <td className="px-3 py-3"><StatusBadge>{record.deliveryStatus}</StatusBadge></td>
                    <td className="px-3 py-3"><StatusBadge>{record.grnStatus}</StatusBadge></td>
                    <td className="px-3 py-3">{record.grnNumber || "—"}</td>
                    <td className="px-3 py-3"><StatusBadge>{record.invoiceSubmission}</StatusBadge></td>
                    <td className="px-3 py-3">{record.invoiceNumber || "—"}</td>
                    <td className="px-3 py-3">{displayDate(record.invoiceDate)}</td>
                    <td className="px-3 py-3"><StatusBadge>{record.paymentStatus}</StatusBadge></td>
                    <td className="px-3 py-3">{displayDate(record.expectedPaymentDate)}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Update status and details for PO ${record.poNumber}`}
                          onClick={() => openEditor(record)}
                        >
                          <Pencil className="size-4" /> Update
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete PO ${record.poNumber}`}
                          className="text-destructive hover:text-destructive"
                          onClick={() => void remove(record)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : records.length ? (
          <EmptyState>No records match your search or stage filter.</EmptyState>
        ) : (
          <div className="rounded-xl border border-dashed border-[#CED9E8] bg-[#F8FAFD] px-5 py-12 text-center">
            <FileSpreadsheet className="mx-auto size-9 text-[#7790AD]" />
            <h2 className="mt-3 font-display text-lg font-semibold uppercase text-navy">
              Your PO tracker is ready
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              Add a purchase order or import your existing Excel sheet. Records are saved in this
              browser for now.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button type="button" onClick={() => openEditor()}>
                <Plus /> Add first PO
              </Button>
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                <ArrowUpFromLine /> Import Excel
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <Dialog
        open={editorOpen}
        onOpenChange={(open) => {
          setEditorOpen(open);
          if (!open) setEditingRecord(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display uppercase text-navy">
              {records.some((record) => record.id === editingRecord?.id) ? "Edit PO record" : "Add PO record"}
            </DialogTitle>
            <DialogDescription>
              Update the purchase order as it moves through delivery, GRN, invoice and payment.
            </DialogDescription>
          </DialogHeader>
          {editingRecord && (
            <form onSubmit={save} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="PO Number" htmlFor="tracker-po-number">
                  <Input
                    id="tracker-po-number"
                    required
                    value={editingRecord.poNumber}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, poNumber: event.target.value })
                    }
                    placeholder="e.g. PO6311-002869"
                  />
                </Field>
                <Field label="PO Value (PKR)" htmlFor="tracker-po-value">
                  <Input
                    id="tracker-po-value"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={editingRecord.poValue}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, poValue: Number(event.target.value) })
                    }
                  />
                </Field>
                <Field label="Delivery Status" htmlFor="tracker-delivery">
                  <select
                    id="tracker-delivery"
                    value={editingRecord.deliveryStatus}
                    onChange={(event) =>
                      setEditingRecord({
                        ...editingRecord,
                        deliveryStatus: event.target.value as GrnDeliveryStatus,
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_DELIVERY_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </Field>
                <Field label="GRN Status" htmlFor="tracker-grn-status">
                  <select
                    id="tracker-grn-status"
                    value={editingRecord.grnStatus}
                    onChange={(event) =>
                      setEditingRecord({
                        ...editingRecord,
                        grnStatus: event.target.value as GrnStatus,
                        ...(event.target.value === "Waiting for GRN"
                          ? {
                              invoiceSubmission: "Not Submitted" as const,
                              paymentStatus: "Not Started" as const,
                              expectedPaymentDate: "",
                            }
                          : {}),
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </Field>
                <Field label="GRN Number" htmlFor="tracker-grn-number">
                  <Input
                    id="tracker-grn-number"
                    value={editingRecord.grnNumber}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, grnNumber: event.target.value })
                    }
                  />
                </Field>
                <Field label="Invoice Submission" htmlFor="tracker-invoice-submission">
                  <select
                    id="tracker-invoice-submission"
                    value={editingRecord.invoiceSubmission}
                    disabled={!canSubmitInvoice}
                    onChange={(event) =>
                      setEditingRecord({
                        ...editingRecord,
                        invoiceSubmission: event.target.value as GrnInvoiceSubmissionStatus,
                        ...(event.target.value === "Not Submitted"
                          ? { paymentStatus: "Not Started" as const, expectedPaymentDate: "" }
                          : {}),
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_INVOICE_SUBMISSION_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                  {!canSubmitInvoice && (
                    <p className="text-xs text-amber-700">Locked until GRN is marked GRN Updated.</p>
                  )}
                </Field>
                <Field label="Invoice Number" htmlFor="tracker-invoice-number">
                  <Input
                    id="tracker-invoice-number"
                    value={editingRecord.invoiceNumber}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, invoiceNumber: event.target.value })
                    }
                  />
                </Field>
                <Field label="Invoice Date" htmlFor="tracker-invoice-date">
                  <Input
                    id="tracker-invoice-date"
                    type="date"
                    value={editingRecord.invoiceDate}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, invoiceDate: event.target.value })
                    }
                  />
                </Field>
                <Field
                  label={`Payment Status${canUpdatePayment ? "" : " · Locked"}`}
                  htmlFor="tracker-payment-status"
                >
                  <select
                    id="tracker-payment-status"
                    value={editingRecord.paymentStatus}
                    disabled={!canUpdatePayment}
                    onChange={(event) =>
                      setEditingRecord({
                        ...editingRecord,
                        paymentStatus: event.target.value as GrnPaymentStatus,
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
                  </select>
                  {!canUpdatePayment && (
                    <p className="text-xs text-amber-700">
                      {!canSubmitInvoice
                        ? "Locked until GRN is updated."
                        : "Locked until the invoice is submitted."}
                    </p>
                  )}
                </Field>
                <Field label="Expected Payment Date" htmlFor="tracker-payment-date">
                  <Input
                    id="tracker-payment-date"
                    type="date"
                    value={editingRecord.expectedPaymentDate}
                    disabled={!canUpdatePayment}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, expectedPaymentDate: event.target.value })
                    }
                  />
                </Field>
              </div>
              <p className="text-xs text-muted-foreground">
                Current stage is calculated automatically from the statuses above.
              </p>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saveRecord.isPending}>
                  {saveRecord.isPending ? "Saving…" : "Save PO"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
