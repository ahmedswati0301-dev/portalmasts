import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  ClipboardList,
  ClipboardCheck,
  CreditCard,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Truck,
} from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  LabelList,
  Pie,
  PieChart,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
  expectedPaymentDateFromInvoiceDate,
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
        content:
          "Track purchase orders from delivery and GRN through invoice submission and payment.",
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
const STAGE_COLORS = ["#F59E0B", "#EA580C", "#8B5CF6", "#2563EB", "#10B981"];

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

const amountFormatter = new Intl.NumberFormat("en-AE", {
  minimumFractionDigits: 2,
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

function POWorkflowPreview({ record }: { record: GrnInvoiceRecord }) {
  const [open, setOpen] = useState(false);
  const confirmed = true;
  const delivered = record.deliveryStatus === "Delivered";
  const grnUpdated = record.grnStatus === "GRN Updated";
  const invoiceSubmitted = record.invoiceSubmission === "Submitted";
  const paymentPaid = record.paymentStatus === "Paid";

  const steps = [
    {
      label: "PO Confirmed",
      detail: "Purchase order added",
      complete: confirmed,
      Icon: CheckCircle2,
      tone: "confirmed",
    },
    {
      label: "Delivery",
      detail: delivered ? "Delivered" : "Pending",
      complete: delivered,
      Icon: Truck,
      tone: "delivery",
    },
    {
      label: "GRN",
      detail: grnUpdated ? "GRN Updated" : "Waiting for GRN",
      complete: grnUpdated,
      Icon: ClipboardCheck,
      tone: "grn",
    },
    {
      label: "Invoice",
      detail: invoiceSubmitted ? "Submitted" : "Not Submitted",
      complete: invoiceSubmitted,
      Icon: ReceiptText,
      tone: "invoice",
    },
    {
      label: "Payment",
      detail: paymentPaid ? "Paid" : record.paymentStatus,
      complete: paymentPaid,
      Icon: CreditCard,
      tone: "payment",
    },
  ];

  const activeIndex = steps.findIndex((step) => !step.complete);
  const currentStage = currentGrnInvoiceStage(record);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="cursor-pointer rounded-md px-1 py-0.5 font-semibold text-navy outline-none transition hover:bg-[#EDF3FA] hover:text-[#24558A] focus-visible:ring-2 focus-visible:ring-[#24558A]/30"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          aria-label={`View workflow for PO ${record.poNumber}`}
        >
          {record.poNumber}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={10}
        className="w-[820px] max-w-[calc(100vw-32px)] rounded-2xl border-0 bg-transparent p-0 shadow-none"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-label={`Workflow for PO ${record.poNumber}`}
      >
        <div className="overflow-hidden rounded-2xl border border-[#CED9E8] bg-white shadow-[0_24px_70px_rgba(15,35,75,0.28)]">
          <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-[#142D70] via-[#1D477F] to-[#126A5B] px-5 py-4 text-white">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">
                PO workflow
              </p>
              <p className="mt-1 text-base font-semibold">{record.poNumber}</p>
            </div>
            <StageBadge stage={currentStage} />
          </div>

          <div className="flex items-start px-5 py-5">
            {steps.map((step, index) => {
              const isActive = index === activeIndex;
              const Icon = step.Icon;
              const iconClass = step.complete
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : isActive
                  ? "border-blue-200 bg-blue-50 text-[#24558A]"
                  : "border-slate-200 bg-slate-50 text-slate-400";

              return (
                <div key={step.label} className="flex min-w-0 flex-1 items-start">
                  <div className="flex w-full min-w-0 flex-col items-center px-1 text-center">
                    <div className="relative">
                      <div
                        className={`grid size-12 place-items-center rounded-2xl border-2 shadow-sm ${iconClass}`}
                      >
                        <Icon className="size-5" strokeWidth={2} />
                      </div>
                      {step.complete && (
                        <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border-2 border-white bg-emerald-500 text-white shadow-sm">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-2 text-xs font-bold ${
                        step.complete
                          ? "text-emerald-800"
                          : isActive
                            ? "text-[#24558A]"
                            : "text-slate-500"
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="mt-1 min-h-8 max-w-[128px] text-[10px] leading-4 text-muted-foreground">
                      {step.detail}
                    </p>
                  </div>
                  {index < steps.length - 1 && (
                    <div
                      className={`mt-5 flex shrink-0 items-center ${
                        step.complete ? "text-emerald-400" : "text-slate-300"
                      }`}
                    >
                      <ArrowRight className="size-4" strokeWidth={2.5} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

type StageChartPoint = { stage: string; count: number };
type PaymentChartPoint = { name: GrnPaymentStatus; value: number };

function POAnalyticsCharts({
  records,
  stageChartData,
  paymentChartData,
  compact = false,
}: {
  records: GrnInvoiceRecord[];
  stageChartData: StageChartPoint[];
  paymentChartData: PaymentChartPoint[];
  compact?: boolean;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <SectionCard
        title="POs by current stage"
        actions={
          <Badge variant="outline" className="bg-primary/5 text-primary">
            {records.length} total
          </Badge>
        }
        className="rounded-xl"
      >
        <p className="mb-2 text-xs text-muted-foreground">
          Each PO appears at its first incomplete workflow step.
        </p>
        <div className={`w-full ${compact ? "h-[230px]" : "h-[310px]"}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={stageChartData}
              layout="vertical"
              margin={{ top: 8, right: 28, left: 8, bottom: 8 }}
            >
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
                domain={[0, "dataMax + 1"]}
                tick={{ fill: "#64748B", fontSize: 11 }}
              />
              <YAxis
                type="category"
                dataKey="stage"
                width={122}
                tickLine={false}
                axisLine={false}
                tick={{ fill: "#475569", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: "#F1F5F9" }}
                formatter={(value) => [`${value} POs`, "Orders"]}
                contentStyle={{
                  borderRadius: 12,
                  borderColor: "#E2E8F0",
                  boxShadow: "0 8px 24px rgba(15, 23, 42, .12)",
                }}
              />
              <Bar
                dataKey="count"
                name="POs"
                background={<Rectangle fill="#F1F5F9" radius={5} />}
                radius={[0, 6, 6, 0]}
                barSize={compact ? 18 : 25}
              >
                {stageChartData.map((entry, index) => (
                  <Cell key={entry.stage} fill={STAGE_COLORS[index] ?? "#24558A"} />
                ))}
                <LabelList
                  dataKey="count"
                  position="right"
                  offset={8}
                  fill="#334155"
                  fontSize={12}
                  fontWeight={600}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>
      <SectionCard
        title="Payment status"
        actions={
          <Badge variant="outline" className="bg-emerald-50 text-emerald-700">
            {paymentChartData.length} active status
            {paymentChartData.length === 1 ? "" : "es"}
          </Badge>
        }
        className="rounded-xl"
      >
        <p className="mb-2 text-xs text-muted-foreground">
          Payment actions unlock after GRN update and invoice submission.
        </p>
        <div className={`w-full ${compact ? "h-[210px]" : "h-[275px]"}`}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={paymentChartData}
                dataKey="value"
                nameKey="name"
                innerRadius={compact ? 54 : 72}
                outerRadius={compact ? 78 : 108}
                paddingAngle={3}
                stroke="#FFFFFF"
                strokeWidth={3}
              >
                <Label
                  value={records.length}
                  position="center"
                  fill="#142D70"
                  fontSize={compact ? 24 : 30}
                  fontWeight={700}
                />
                {paymentChartData.map((entry) => (
                  <Cell key={entry.name} fill={PAYMENT_COLORS[entry.name]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value) => [`${value} POs`, "Records"]}
                contentStyle={{
                  borderRadius: 12,
                  borderColor: "#E2E8F0",
                  boxShadow: "0 8px 24px rgba(15, 23, 42, .12)",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {GRN_PAYMENT_STATUSES.map((status) => {
            const count = records.filter((record) => record.paymentStatus === status).length;
            return (
              <div
                key={status}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: PAYMENT_COLORS[status] }}
                  />
                  <span className="truncate">{status}</span>
                </span>
                <span className="font-semibold tabular-nums text-navy">{count}</span>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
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
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [analyticsPreviewOpen, setAnalyticsPreviewOpen] = useState(false);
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
    setEditingRecord(
      record
        ? {
            ...record,
            expectedPaymentDate:
              record.expectedPaymentDate || expectedPaymentDateFromInvoiceDate(record.invoiceDate),
          }
        : emptyRecord(),
    );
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

  const awaitingGrn = records.filter(
    (record) => currentGrnInvoiceStage(record) === "Awaiting GRN",
  ).length;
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
          <div
            className="relative"
            onMouseEnter={() => setAnalyticsPreviewOpen(true)}
            onMouseLeave={() => setAnalyticsPreviewOpen(false)}
          >
            <Button
              type="button"
              variant="outline"
              className="border-primary/30 bg-gradient-to-r from-[#142D70] to-[#24558A] text-white shadow-md shadow-blue-950/10 transition hover:-translate-y-0.5 hover:border-[#1C3F76] hover:from-[#10245B] hover:to-[#1D477F] hover:text-white hover:shadow-lg"
              title="Hover to preview or click to open full PO analytics"
              aria-label="View PO analytics"
              onClick={() => {
                setAnalyticsPreviewOpen(false);
                setAnalyticsOpen(true);
              }}
              disabled={!records.length}
            >
              <ChartNoAxesCombined /> Analytics
            </Button>
            {analyticsPreviewOpen && records.length > 0 && (
              <div
                role="region"
                aria-label="PO analytics preview"
                className="absolute right-0 top-full z-[60] mt-2 w-[min(94vw,860px)] origin-top-right animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-200"
              >
                <div className="overflow-hidden rounded-2xl border border-[#D8E2EF] bg-background shadow-[0_24px_70px_rgba(15,35,75,0.28)]">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#142D70] via-[#1D477F] to-[#126A5B] px-4 py-3.5 text-white sm:px-5">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-xl bg-white/15">
                        <ChartNoAxesCombined className="size-5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold">PO analytics preview</p>
                        <p className="text-xs text-white/75">
                          {records.length} purchase orders · live status overview
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      className="bg-white text-[#142D70] hover:bg-white/90"
                      onClick={() => {
                        setAnalyticsPreviewOpen(false);
                        setAnalyticsOpen(true);
                      }}
                    >
                      Open full analytics
                      <ChartNoAxesCombined />
                    </Button>
                  </div>
                  <div className="max-h-[70vh] overflow-y-auto bg-[#F4F7FB] p-3 sm:p-4">
                    <POAnalyticsCharts
                      records={records}
                      stageChartData={stageChartData}
                      paymentChartData={paymentChartData}
                      compact
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          <Button type="button" onClick={() => openEditor()}>
            <Plus /> Add PO
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total POs" value={String(records.length)} tone="blue" />
        <StatCard label="Awaiting GRN" value={String(awaitingGrn)} tone="orange" />
        <StatCard label="Awaiting Invoice" value={String(awaitingInvoice)} tone="violet" />
        <StatCard label="Awaiting Payment" value={String(awaitingPayment)} tone="green" />
      </div>

      <Dialog open={analyticsOpen} onOpenChange={setAnalyticsOpen}>
        <DialogContent className="max-h-[92vh] overflow-hidden p-0 sm:max-w-7xl">
          <div className="max-h-[92vh] overflow-y-auto">
            <div className="bg-gradient-to-r from-[#142D70] via-[#1D477F] to-[#126A5B] px-5 py-5 text-white sm:px-7">
              <DialogHeader className="space-y-2">
                <DialogTitle className="flex items-center gap-2 font-display text-xl uppercase text-white">
                  <ChartNoAxesCombined className="size-5" /> PO Analytics
                </DialogTitle>
                <DialogDescription className="text-sm text-white/75">
                  A live view of {records.length} purchase orders across workflow and payment
                  stages.
                </DialogDescription>
              </DialogHeader>
            </div>
            <div className="space-y-5 bg-[#F4F7FB] p-4 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard label="Total POs" value={String(records.length)} tone="blue" />
                <StatCard label="Awaiting Payment" value={String(awaitingPayment)} tone="green" />
                <StatCard
                  label="Completed"
                  value={String(records.filter((record) => record.paymentStatus === "Paid").length)}
                  tone="good"
                />
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <SectionCard
                  title="POs by current stage"
                  actions={
                    <Badge variant="outline" className="bg-primary/5 text-primary">
                      {records.length} total
                    </Badge>
                  }
                  className="rounded-xl"
                >
                  <p className="mb-2 text-xs text-muted-foreground">
                    Each PO appears at its first incomplete workflow step.
                  </p>
                  <div className="h-[310px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stageChartData}
                        layout="vertical"
                        margin={{ top: 8, right: 28, left: 8, bottom: 8 }}
                      >
                        <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" horizontal={false} />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tickLine={false}
                          axisLine={false}
                          domain={[0, "dataMax + 1"]}
                          tick={{ fill: "#64748B", fontSize: 11 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="stage"
                          width={122}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: "#475569", fontSize: 11 }}
                        />
                        <Tooltip
                          cursor={{ fill: "#F1F5F9" }}
                          formatter={(value) => [`${value} POs`, "Orders"]}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E2E8F0",
                            boxShadow: "0 8px 24px rgba(15, 23, 42, .12)",
                          }}
                        />
                        <Bar
                          dataKey="count"
                          name="POs"
                          background={<Rectangle fill="#F1F5F9" radius={5} />}
                          radius={[0, 6, 6, 0]}
                          barSize={25}
                        >
                          {stageChartData.map((entry, index) => (
                            <Cell key={entry.stage} fill={STAGE_COLORS[index]} />
                          ))}
                          <LabelList
                            dataKey="count"
                            position="right"
                            offset={8}
                            fill="#334155"
                            fontSize={12}
                            fontWeight={600}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </SectionCard>
                <SectionCard
                  title="Payment status"
                  actions={
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700">
                      {paymentChartData.length} active status
                      {paymentChartData.length === 1 ? "" : "es"}
                    </Badge>
                  }
                  className="rounded-xl"
                >
                  <p className="mb-2 text-xs text-muted-foreground">
                    Payment actions remain locked until GRN and invoice submission are complete.
                  </p>
                  <div className="h-[275px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentChartData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={72}
                          outerRadius={108}
                          paddingAngle={3}
                          stroke="#FFFFFF"
                          strokeWidth={3}
                        >
                          <Label
                            value={records.length}
                            position="center"
                            fill="#142D70"
                            fontSize={30}
                            fontWeight={700}
                          />
                          {paymentChartData.map((entry) => (
                            <Cell key={entry.name} fill={PAYMENT_COLORS[entry.name]} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => [`${value} POs`, "Records"]}
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#E2E8F0",
                            boxShadow: "0 8px 24px rgba(15, 23, 42, .12)",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {GRN_PAYMENT_STATUSES.map((status) => {
                      const count = records.filter(
                        (record) => record.paymentStatus === status,
                      ).length;
                      return (
                        <div
                          key={status}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs"
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: PAYMENT_COLORS[status] }}
                            />
                            <span className="truncate">{status}</span>
                          </span>
                          <span className="font-semibold tabular-nums text-navy">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {tracker.isError && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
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
                  <th className="bg-[#24558A] px-3 py-3 text-right font-semibold">
                    PO Value (AED)
                  </th>
                  <th className="bg-[#24558A] px-3 py-3 text-left font-semibold">Current Stage</th>
                  <th className="bg-[#08775E] px-3 py-3 text-left font-semibold">Delivery</th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">Invoice No</th>
                  <th className="bg-[#94360F] px-3 py-3 text-left font-semibold">GRN Status</th>
                  <th className="bg-[#94360F] px-3 py-3 text-left font-semibold">GRN Number</th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">
                    Invoice Submission
                  </th>
                  <th className="bg-[#5141A5] px-3 py-3 text-left font-semibold">Invoice Date</th>
                  <th className="bg-[#0A713F] px-3 py-3 text-left font-semibold">Payment</th>
                  <th className="bg-[#0A713F] px-3 py-3 text-left font-semibold">
                    Expected Payment
                  </th>
                  <th className="sticky right-0 z-40 bg-[#203A66] px-3 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record, index) => (
                  <tr key={record.id} className="group border-b border-border/80 hover:bg-muted/40">
                    <td className="px-3 py-3 text-muted-foreground">{index + 1}</td>
                    <td className="px-3 py-3 font-semibold text-navy">
                      <POWorkflowPreview record={record} />
                    </td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">
                      {amountFormatter.format(record.poValue)}
                    </td>
                    <td className="px-3 py-3">
                      <StageBadge stage={currentGrnInvoiceStage(record)} />
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge>{record.deliveryStatus}</StatusBadge>
                    </td>
                    <td className="px-3 py-3">{record.invoiceNumber || "—"}</td>
                    <td className="px-3 py-3">
                      <StatusBadge>{record.grnStatus}</StatusBadge>
                    </td>
                    <td className="px-3 py-3">{record.grnNumber || "—"}</td>
                    <td className="px-3 py-3">
                      <StatusBadge>{record.invoiceSubmission}</StatusBadge>
                    </td>
                    <td className="px-3 py-3">{displayDate(record.invoiceDate)}</td>
                    <td className="px-3 py-3">
                      <StatusBadge>{record.paymentStatus}</StatusBadge>
                    </td>
                    <td className="px-3 py-3">
                      {displayDate(
                        record.expectedPaymentDate ||
                          expectedPaymentDateFromInvoiceDate(record.invoiceDate),
                      )}
                    </td>
                    <td className="sticky right-0 z-40 bg-background px-3 py-3 group-hover:bg-muted/40">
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
              {records.some((record) => record.id === editingRecord?.id)
                ? "Edit PO record"
                : "Add PO record"}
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
                <Field label="PO Value (AED)" htmlFor="tracker-po-value">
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
                    {GRN_DELIVERY_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Invoice No (Optional)" htmlFor="tracker-invoice-number">
                  <Input
                    id="tracker-invoice-number"
                    value={editingRecord.invoiceNumber}
                    onChange={(event) =>
                      setEditingRecord({ ...editingRecord, invoiceNumber: event.target.value })
                    }
                  />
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
                              expectedPaymentDate: expectedPaymentDateFromInvoiceDate(
                                editingRecord.invoiceDate,
                              ),
                            }
                          : {}),
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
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
                          ? {
                              paymentStatus: "Not Started" as const,
                              expectedPaymentDate: expectedPaymentDateFromInvoiceDate(
                                editingRecord.invoiceDate,
                              ),
                            }
                          : {}),
                      })
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {GRN_INVOICE_SUBMISSION_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                  {!canSubmitInvoice && (
                    <p className="text-xs text-amber-700">
                      Locked until GRN is marked GRN Updated.
                    </p>
                  )}
                </Field>
                <Field label="Invoice Date" htmlFor="tracker-invoice-date">
                  <Input
                    id="tracker-invoice-date"
                    type="date"
                    value={editingRecord.invoiceDate}
                    onChange={(event) =>
                      setEditingRecord({
                        ...editingRecord,
                        invoiceDate: event.target.value,
                        expectedPaymentDate: expectedPaymentDateFromInvoiceDate(event.target.value),
                      })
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
                    {GRN_PAYMENT_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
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
                      setEditingRecord({
                        ...editingRecord,
                        expectedPaymentDate: event.target.value,
                      })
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
