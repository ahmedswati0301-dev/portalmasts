import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  CalendarRange,
  Download,
  FileSpreadsheet,
  FileText,
  Files,
  Landmark,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAllDocuments, useFinancials, useSettings } from "@/hooks/use-data";
import {
  buildDocumentRegisterWorkbook,
  buildFinancialWorkbook,
  buildInvoiceWorkbook,
  type FinancialSheetName,
} from "@/services/excel/export-financial";
import { buildPnlWorkbook } from "@/services/excel/export-pnl";
import { buildFinancialReportPdf } from "@/services/pdf/financial-report";
import { downloadBlob } from "@/services/pdf/generate";
import { formatLongDate, formatMoney } from "@/services/calc";
import { documentTotals, todayIso } from "@/services/calc";
import { DOC_LABELS, type CompanySettings, type DocumentRecord } from "@/types";

export const Route = createFileRoute("/exports")({
  head: () => ({ meta: [{ title: "Export Center — Document Studio" }] }),
  component: ExportCenterPage,
});

type RangeMode = "month" | "year" | "custom" | "all";

const EXPORT_CARD_CLASS =
  "group relative flex min-h-[228px] flex-col overflow-hidden rounded-xl border border-l-4 p-5 shadow-md shadow-slate-900/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg";

const EXPORT_BUTTON_THEMES = {
  tax: "border-sky-500 bg-sky-100 text-sky-950 hover:border-sky-600 hover:bg-sky-200 hover:text-sky-950 dark:border-sky-400/50 dark:bg-sky-400/15 dark:text-sky-100 dark:hover:bg-sky-400/25",
  sales:
    "border-emerald-500 bg-emerald-100 text-emerald-950 hover:border-emerald-600 hover:bg-emerald-200 hover:text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-400/15 dark:text-emerald-100 dark:hover:bg-emerald-400/25",
  vat: "border-orange-500 bg-orange-100 text-orange-950 hover:border-orange-600 hover:bg-orange-200 hover:text-orange-950 dark:border-orange-400/50 dark:bg-orange-400/15 dark:text-orange-100 dark:hover:bg-orange-400/25",
  profitLoss:
    "border-teal-500 bg-teal-100 text-teal-950 hover:border-teal-600 hover:bg-teal-200 hover:text-teal-950 dark:border-teal-400/50 dark:bg-teal-400/15 dark:text-teal-100 dark:hover:bg-teal-400/25",
  pdf: "border-violet-500 bg-violet-100 text-violet-950 hover:border-violet-600 hover:bg-violet-200 hover:text-violet-950 dark:border-violet-400/50 dark:bg-violet-400/15 dark:text-violet-100 dark:hover:bg-violet-400/25",
} as const;

function inRange(
  record: Pick<DocumentRecord, "date">,
  mode: RangeMode,
  month: string,
  year: string,
  from: string,
  to: string,
) {
  if (mode === "month") return record.date.slice(0, 7) === month;
  if (mode === "year") return record.date.slice(0, 4) === year;
  if (mode === "custom") return (!from || record.date >= from) && (!to || record.date <= to);
  return true;
}

function ExportCenterPage() {
  const allDocuments = useAllDocuments();
  const financials = useFinancials();
  const settings = useSettings();
  const [mode, setMode] = useState<RangeMode>("all");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [year, setYear] = useState(() => todayIso().slice(0, 4));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const period =
    mode === "month"
      ? month
      : mode === "year"
        ? year
        : mode === "custom"
          ? `${from || "start"}-to-${to || "today"}`
          : "all-time";
  const all = allDocuments.data ?? [];
  const visibleDocuments = all.filter((doc) => inRange(doc, mode, month, year, from, to));
  const selectedDocuments = visibleDocuments.filter((doc) => selectedIds.includes(doc.id));
  const filteredInvoices = all.filter(
    (doc) =>
      doc.type === "tax_invoice" &&
      doc.status === "finalized" &&
      inRange(doc, mode, month, year, from, to),
  );
  const filteredFinancialEntries = (financials.data ?? []).filter((entry) =>
    inRange(entry, mode, month, year, from, to),
  );
  const internalPnlCount = filteredFinancialEntries.filter(
    (entry) => entry.source === "profit_loss_record",
  ).length;
  const currency = settings.data?.currency ?? "AED";
  const periodDisplay = { month, year, custom: "Custom", all: "All time" }[mode];

  const runExport = async (filename: string, task: (company: CompanySettings) => Promise<Blob>) => {
    if (!settings.data) {
      toast.error("Company settings are not ready. Try again in a moment.");
      return;
    }
    setExporting(true);
    try {
      downloadBlob(await task(settings.data), filename);
      toast.success(`${filename} is ready.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The export could not be created.");
    } finally {
      setExporting(false);
    }
  };

  const exportFinancial = (sheets: FinancialSheetName[], filename: string) =>
    runExport(filename, (company) =>
      buildFinancialWorkbook(filteredInvoices, company, period, sheets),
    );

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((previous) =>
      checked ? [...new Set([...previous, id])] : previous.filter((item) => item !== id),
    );
  };

  const toggleVisible = (checked: boolean) => {
    const visibleIds = new Set(visibleDocuments.map((doc) => doc.id));
    setSelectedIds((previous) =>
      checked
        ? [...new Set([...previous, ...visibleIds])]
        : previous.filter((id) => !visibleIds.has(id)),
    );
  };

  return (
    <div className="space-y-6">
      <PageTitle
        icon={Download}
        actions={
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground shadow-card">
            <ShieldCheck className="size-4 text-success" />
            <span>
              Reporting scope: <strong className="text-foreground">{period}</strong>
            </span>
          </div>
        }
      >
        Export Center
      </PageTitle>
      <p className="-mt-3 text-sm text-muted-foreground">
        Prepare accurate Excel and PDF reports from finalized invoices and internal finance records.
      </p>
      {allDocuments.isError && (
        <p role="alert" className="text-sm text-destructive">
          {allDocuments.error.message}
        </p>
      )}
      {financials.isError && (
        <p role="alert" className="text-sm text-destructive">
          {financials.error.message}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-amber-300/80 border-t-4 border-t-amber-500 bg-gradient-to-br from-amber-100/90 via-amber-50/70 to-card p-4 shadow-md shadow-amber-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-amber-400/35 dark:border-t-amber-400 dark:from-amber-400/[0.14]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Reporting period
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-amber-500 text-white shadow-sm shadow-amber-700/20 dark:bg-amber-400 dark:text-amber-950">
              <CalendarRange className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {periodDisplay}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-sky-300/80 border-t-4 border-t-sky-500 bg-gradient-to-br from-sky-100/90 via-sky-50/70 to-card p-4 shadow-md shadow-sky-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-sky-400/35 dark:border-t-sky-400 dark:from-sky-400/[0.14]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Saved documents
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-sky-500 text-white shadow-sm shadow-sky-700/20 dark:bg-sky-400 dark:text-sky-950">
              <Files className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {visibleDocuments.length}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-emerald-300/80 border-t-4 border-t-emerald-500 bg-gradient-to-br from-emerald-100/90 via-emerald-50/70 to-card p-4 shadow-md shadow-emerald-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-emerald-400/35 dark:border-t-emerald-400 dark:from-emerald-400/[0.14]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Finalized invoices
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-emerald-600 text-white shadow-sm shadow-emerald-700/20 dark:bg-emerald-400 dark:text-emerald-950">
              <ReceiptText className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {filteredInvoices.length}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-teal-300/80 border-t-4 border-t-teal-500 bg-gradient-to-br from-teal-100/90 via-teal-50/70 to-card p-4 shadow-md shadow-teal-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-teal-400/35 dark:border-t-teal-400 dark:from-teal-400/[0.14]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Internal P&amp;L records
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-teal-600 text-white shadow-sm shadow-teal-700/20 dark:bg-teal-400 dark:text-teal-950">
              <TrendingUp className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {internalPnlCount}
          </p>
        </article>
      </div>

      <SectionCard title="Reporting period" className="overflow-hidden rounded-xl">
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-100/90 via-amber-50/70 to-card px-4 py-4 shadow-sm">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm shadow-amber-700/20">
            <CalendarRange className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight text-foreground">
              Choose the records included in every report
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              This date scope applies to financial exports and the selected-document register.
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-slate-300/80 bg-slate-50/90 p-4 shadow-inner dark:border-border/70 dark:bg-muted/20">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Date filter" htmlFor="export-mode" className="w-full sm:w-auto">
              <select
                id="export-mode"
                className="h-9 w-full rounded-lg border border-input bg-card px-3 text-sm shadow-sm sm:w-44"
                value={mode}
                onChange={(event) => setMode(event.target.value as RangeMode)}
              >
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
                <option value="custom">Custom date range</option>
                <option value="all">All time</option>
              </select>
            </Field>
            {mode === "month" && (
              <Field label="Month" htmlFor="export-month" className="w-full sm:w-auto">
                <Input
                  id="export-month"
                  className="rounded-lg bg-card shadow-sm"
                  type="month"
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                />
              </Field>
            )}
            {mode === "year" && (
              <Field label="Year" htmlFor="export-year" className="w-full sm:w-auto">
                <Input
                  id="export-year"
                  className="rounded-lg bg-card shadow-sm"
                  type="number"
                  min="2000"
                  max="2100"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                />
              </Field>
            )}
            {mode === "custom" && (
              <>
                <Field label="From" htmlFor="export-from" className="w-full sm:w-auto">
                  <Input
                    id="export-from"
                    className="rounded-lg bg-card shadow-sm"
                    type="date"
                    value={from}
                    onChange={(event) => setFrom(event.target.value)}
                  />
                </Field>
                <Field label="To" htmlFor="export-to" className="w-full sm:w-auto">
                  <Input
                    id="export-to"
                    className="rounded-lg bg-card shadow-sm"
                    type="date"
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                  />
                </Field>
              </>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border/60 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-100 px-3 py-1.5 text-xs font-semibold text-sky-900 dark:border-sky-400/35 dark:bg-sky-400/15 dark:text-sky-100">
              <Files className="size-3.5" />
              {visibleDocuments.length} saved documents
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-100">
              <ReceiptText className="size-3.5" />
              {filteredInvoices.length} finalized invoices
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-100 px-3 py-1.5 text-xs font-semibold text-teal-900 dark:border-teal-400/35 dark:bg-teal-400/15 dark:text-teal-100">
              <TrendingUp className="size-3.5" />
              {internalPnlCount} internal P&amp;L records
            </span>
            <span className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-border dark:bg-card dark:text-foreground">
              {currency}
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Financial report exports" className="overflow-hidden rounded-xl">
        <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-amber-300/80 border-l-4 border-l-amber-500 bg-gradient-to-br from-amber-100/90 to-card p-4 shadow-md shadow-amber-950/5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm shadow-amber-700/20">
              <ReceiptText className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Invoice-led reports</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                VAT, customer and tax invoice reports use finalized Supabase invoices only.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-emerald-300/80 border-l-4 border-l-emerald-500 bg-gradient-to-br from-emerald-100/90 to-card p-4 shadow-md shadow-emerald-950/5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-700/20">
              <TrendingUp className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Combined performance</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Profit &amp; Loss combines finalized invoices with standalone internal records.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-indigo-300/80 border-l-4 border-l-indigo-600 bg-gradient-to-br from-indigo-100/90 to-card p-4 shadow-md shadow-indigo-950/5 transition hover:-translate-y-0.5 hover:shadow-lg md:col-span-2 xl:col-span-1">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-700/20">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Clean audit scope</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Draft and cancelled invoices are automatically excluded from financial registers.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <article
            className={`${EXPORT_CARD_CLASS} border-amber-300/80 border-l-amber-500 bg-gradient-to-br from-amber-100/90 via-amber-50/70 to-card hover:border-amber-500/80 dark:border-amber-400/30 dark:border-l-amber-400 dark:from-amber-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-amber-400/20 blur-2xl transition group-hover:bg-amber-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-amber-500 text-white ring-1 ring-inset ring-amber-600/30 shadow-sm transition group-hover:scale-105">
                <FileSpreadsheet className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Excel workbook
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              Complete financial reports
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              Executive summary, VAT, customer sales and profitability sheets.
            </p>
            <Button
              className="relative z-10 mt-5 w-full"
              disabled={exporting || allDocuments.isLoading}
              onClick={() =>
                void runExport(`financial-reports-${period}.xlsx`, (company) =>
                  buildFinancialWorkbook(filteredInvoices, company, period),
                )
              }
            >
              <Download /> Download workbook
            </Button>
          </article>

          <article
            className={`${EXPORT_CARD_CLASS} border-sky-300/80 border-l-sky-500 bg-gradient-to-br from-sky-100/90 via-sky-50/70 to-card hover:border-sky-500/80 dark:border-sky-400/30 dark:border-l-sky-400 dark:from-sky-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-sky-400/20 blur-2xl transition group-hover:bg-sky-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-sky-500 text-white ring-1 ring-inset ring-sky-600/30 shadow-sm transition group-hover:scale-105 dark:bg-sky-400 dark:text-sky-950">
                <Landmark className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Tax register
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              Finalized tax invoices
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              Export an invoice-level register suitable for VAT review and accounting.
            </p>
            <Button
              variant="outline"
              className={`${EXPORT_BUTTON_THEMES.tax} relative z-10 mt-5 w-full`}
              disabled={exporting || allDocuments.isLoading}
              onClick={() =>
                void runExport(`tax-invoices-${period}.xlsx`, (company) =>
                  buildInvoiceWorkbook(filteredInvoices, company, period),
                )
              }
            >
              <FileSpreadsheet /> Export invoices
            </Button>
          </article>

          <article
            className={`${EXPORT_CARD_CLASS} border-emerald-300/80 border-l-emerald-600 bg-gradient-to-br from-emerald-100/90 via-emerald-50/70 to-card hover:border-emerald-500/80 dark:border-emerald-400/30 dark:border-l-emerald-400 dark:from-emerald-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-emerald-400/20 blur-2xl transition group-hover:bg-emerald-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-emerald-600 text-white ring-1 ring-inset ring-emerald-700/30 shadow-sm transition group-hover:scale-105">
                <Users className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Sales analysis
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              Customer sales
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              Review revenue, VAT and sales performance grouped by customer.
            </p>
            <Button
              variant="outline"
              className={`${EXPORT_BUTTON_THEMES.sales} relative z-10 mt-5 w-full`}
              disabled={exporting || allDocuments.isLoading}
              onClick={() =>
                void exportFinancial(
                  ["Executive Summary", "Customer Sales"],
                  `customer-sales-${period}.xlsx`,
                )
              }
            >
              <Users /> Export customer report
            </Button>
          </article>

          <article
            className={`${EXPORT_CARD_CLASS} border-orange-300/80 border-l-orange-500 bg-gradient-to-br from-orange-100/90 via-orange-50/70 to-card hover:border-orange-500/80 dark:border-orange-400/30 dark:border-l-orange-400 dark:from-orange-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-orange-400/20 blur-2xl transition group-hover:bg-orange-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-orange-500 text-white ring-1 ring-inset ring-orange-600/30 shadow-sm transition group-hover:scale-105 dark:bg-orange-400 dark:text-orange-950">
                <ReceiptText className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Tax summary
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              VAT report
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              Download the VAT summary and executive totals for filing support.
            </p>
            <Button
              variant="outline"
              className={`${EXPORT_BUTTON_THEMES.vat} relative z-10 mt-5 w-full`}
              disabled={exporting || allDocuments.isLoading}
              onClick={() =>
                void exportFinancial(
                  ["Executive Summary", "VAT Summary"],
                  `vat-report-${period}.xlsx`,
                )
              }
            >
              <FileSpreadsheet /> Export VAT report
            </Button>
          </article>

          <article
            className={`${EXPORT_CARD_CLASS} border-teal-300/80 border-l-teal-600 bg-gradient-to-br from-teal-100/90 via-teal-50/70 to-card hover:border-teal-500/80 dark:border-teal-400/30 dark:border-l-teal-400 dark:from-teal-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-teal-400/20 blur-2xl transition group-hover:bg-teal-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-teal-600 text-white ring-1 ring-inset ring-teal-700/30 shadow-sm transition group-hover:scale-105">
                <TrendingUp className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Management report
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              Profit &amp; Loss
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              Combine invoice revenue with internal costs and expense records.
            </p>
            <Button
              variant="outline"
              className={`${EXPORT_BUTTON_THEMES.profitLoss} relative z-10 mt-5 w-full`}
              disabled={exporting || financials.isLoading}
              onClick={() =>
                void runExport(`profit-loss-${period}.xlsx`, (company) =>
                  buildPnlWorkbook(
                    filteredFinancialEntries,
                    period,
                    company.currency || currency,
                    company,
                  ),
                )
              }
            >
              <TrendingUp /> Export P&amp;L
            </Button>
          </article>

          <article
            className={`${EXPORT_CARD_CLASS} border-violet-300/80 border-l-violet-600 bg-gradient-to-br from-violet-100/90 via-violet-50/70 to-card hover:border-violet-500/80 dark:border-violet-400/30 dark:border-l-violet-400 dark:from-violet-400/[0.14]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-violet-400/20 blur-2xl transition group-hover:bg-violet-400/30"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-violet-600 text-white ring-1 ring-inset ring-violet-700/30 shadow-sm transition group-hover:scale-105 dark:bg-violet-400 dark:text-violet-950">
                <FileText className="size-5" />
              </div>
              <span className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                PDF document
              </span>
            </div>
            <h3 className="relative z-10 text-[15px] font-semibold tracking-tight text-navy">
              Financial summary
            </h3>
            <p className="relative z-10 mt-1 flex-1 text-[13px] leading-5 text-muted-foreground">
              A shareable PDF overview of key totals and reporting scope.
            </p>
            <Button
              variant="outline"
              className={`${EXPORT_BUTTON_THEMES.pdf} relative z-10 mt-5 w-full`}
              disabled={exporting || allDocuments.isLoading}
              onClick={() =>
                void runExport(`financial-report-${period}.pdf`, (company) =>
                  buildFinancialReportPdf(filteredInvoices, company, period),
                )
              }
            >
              <FileText /> Download PDF
            </Button>
          </article>
        </div>
      </SectionCard>

      <SectionCard title={`Export selected document data (${selectedDocuments.length} selected)`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-xl items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-navy/10 text-navy">
              <Files className="size-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">Build a document register</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Selection respects the reporting period. Internal cost prices are excluded to keep
                customer-facing data safe.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => toggleVisible(true)}>
              Select visible
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => toggleVisible(false)}>
              Clear visible
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedDocuments.length || exporting}
              onClick={() =>
                void runExport(`selected-documents-${period}.xlsx`, (company) =>
                  buildDocumentRegisterWorkbook(selectedDocuments, company, period),
                )
              }
            >
              <Download /> Export selection
            </Button>
          </div>
        </div>
        {allDocuments.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading saved documents…</p>
        ) : visibleDocuments.length === 0 ? (
          <EmptyState>No saved documents match this date range.</EmptyState>
        ) : (
          <div className="app-table-scroll overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="bg-navy text-left text-navy-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <Checkbox
                      aria-label="Select all visible documents"
                      checked={visibleDocuments.every((doc) => selectedIds.includes(doc.id))}
                      onCheckedChange={(checked) => toggleVisible(checked === true)}
                    />
                  </th>
                  <th className="px-3 py-2.5">Number</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {visibleDocuments.map((doc) => {
                  const totals = documentTotals(doc);
                  return (
                    <tr key={doc.id} className="border-b border-border">
                      <td className="px-3 py-2.5">
                        <Checkbox
                          aria-label={`Select ${doc.number}`}
                          checked={selectedIds.includes(doc.id)}
                          onCheckedChange={(checked) => toggleOne(doc.id, checked === true)}
                        />
                      </td>
                      <td className="px-3 py-2.5 font-semibold">{doc.number}</td>
                      <td className="px-3 py-2.5">{DOC_LABELS[doc.type]}</td>
                      <td className="px-3 py-2.5">{formatLongDate(doc.date)}</td>
                      <td className="px-3 py-2.5">{doc.customer.name}</td>
                      <td className="px-3 py-2.5 text-right">
                        {doc.type === "delivery_note"
                          ? `${totals.totalQty} qty`
                          : formatMoney(totals.total, doc.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
