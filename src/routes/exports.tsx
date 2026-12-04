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
  "group relative flex min-h-[228px] flex-col overflow-hidden rounded-xl border p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg";

const EXPORT_BUTTON_THEMES = {
  tax: "border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300 hover:bg-sky-100 hover:text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200 dark:hover:bg-sky-400/20",
  sales:
    "border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100 hover:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200 dark:hover:bg-emerald-400/20",
  vat: "border-orange-200 bg-orange-50 text-orange-800 hover:border-orange-300 hover:bg-orange-100 hover:text-orange-900 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-200 dark:hover:bg-orange-400/20",
  profitLoss:
    "border-teal-200 bg-teal-50 text-teal-800 hover:border-teal-300 hover:bg-teal-100 hover:text-teal-900 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20",
  pdf: "border-violet-200 bg-violet-50 text-violet-800 hover:border-violet-300 hover:bg-violet-100 hover:text-violet-900 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200 dark:hover:bg-violet-400/20",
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
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-amber-200/70 bg-gradient-to-br from-amber-50/90 via-card to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-amber-400/20 dark:from-amber-400/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Reporting period
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300">
              <CalendarRange className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {periodDisplay}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-sky-200/70 bg-gradient-to-br from-sky-50/90 via-card to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-sky-400/20 dark:from-sky-400/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Saved documents
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">
              <Files className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {visibleDocuments.length}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-card to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-emerald-400/20 dark:from-emerald-400/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Finalized invoices
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300">
              <ReceiptText className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {filteredInvoices.length}
          </p>
        </article>
        <article className="group relative min-h-[126px] overflow-hidden rounded-xl border border-teal-200/70 bg-gradient-to-br from-teal-50/90 via-card to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-teal-400/20 dark:from-teal-400/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Internal P&amp;L records
            </p>
            <span className="grid size-9 place-items-center rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
              <TrendingUp className="size-4" />
            </span>
          </div>
          <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
            {internalPnlCount}
          </p>
        </article>
      </div>

      <SectionCard title="Reporting period" className="overflow-hidden rounded-xl">
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-primary/20 bg-gradient-to-r from-primary/[0.12] via-primary/[0.04] to-card px-4 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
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
        <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/70 bg-sky-50/80 px-3 py-1.5 text-xs font-medium text-sky-800 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-200">
              <Files className="size-3.5" />
              {visibleDocuments.length} saved documents
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
              <ReceiptText className="size-3.5" />
              {filteredInvoices.length} finalized invoices
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/70 bg-teal-50/80 px-3 py-1.5 text-xs font-medium text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
              <TrendingUp className="size-3.5" />
              {internalPnlCount} internal P&amp;L records
            </span>
            <span className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
              {currency}
            </span>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Financial report exports" className="overflow-hidden rounded-xl">
        <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200/70 bg-gradient-to-br from-amber-50/80 to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
              <ReceiptText className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Invoice-led reports</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                VAT, customer and tax invoice reports use finalized Supabase invoices only.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/80 to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
              <TrendingUp className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">Combined performance</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Profit &amp; Loss combines finalized invoices with standalone internal records.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-navy/15 bg-gradient-to-br from-navy/[0.06] to-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md md:col-span-2 xl:col-span-1">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-navy/10 text-navy">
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
            className={`${EXPORT_CARD_CLASS} border-amber-200/70 bg-gradient-to-br from-amber-50/90 via-card to-card hover:border-amber-400/70 dark:border-amber-400/20 dark:from-amber-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-amber-400/10 blur-2xl transition group-hover:bg-amber-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-inset ring-primary/15 transition group-hover:scale-105">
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
            className={`${EXPORT_CARD_CLASS} border-sky-200/70 bg-gradient-to-br from-sky-50/90 via-card to-card hover:border-sky-400/70 dark:border-sky-400/20 dark:from-sky-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-sky-400/10 blur-2xl transition group-hover:bg-sky-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700 ring-1 ring-inset ring-sky-200 transition group-hover:scale-105 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/20">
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
            className={`${EXPORT_CARD_CLASS} border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 via-card to-card hover:border-emerald-400/70 dark:border-emerald-400/20 dark:from-emerald-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-emerald-400/10 blur-2xl transition group-hover:bg-emerald-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-success/10 text-success ring-1 ring-inset ring-success/15 transition group-hover:scale-105">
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
            className={`${EXPORT_CARD_CLASS} border-orange-200/70 bg-gradient-to-br from-orange-50/90 via-card to-card hover:border-orange-400/70 dark:border-orange-400/20 dark:from-orange-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-orange-400/10 blur-2xl transition group-hover:bg-orange-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-orange-100 text-orange-700 ring-1 ring-inset ring-orange-200 transition group-hover:scale-105 dark:bg-orange-400/10 dark:text-orange-300 dark:ring-orange-400/20">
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
            className={`${EXPORT_CARD_CLASS} border-teal-200/70 bg-gradient-to-br from-teal-50/90 via-card to-card hover:border-teal-400/70 dark:border-teal-400/20 dark:from-teal-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-teal-400/10 blur-2xl transition group-hover:bg-teal-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-success/10 text-success ring-1 ring-inset ring-success/15 transition group-hover:scale-105">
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
            className={`${EXPORT_CARD_CLASS} border-violet-200/70 bg-gradient-to-br from-violet-50/90 via-card to-card hover:border-violet-400/70 dark:border-violet-400/20 dark:from-violet-400/[0.08]`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full bg-violet-400/10 blur-2xl transition group-hover:bg-violet-400/20"
            />
            <div className="relative z-10 mb-5 flex items-center justify-between">
              <div className="flex size-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700 ring-1 ring-inset ring-violet-200 transition group-hover:scale-105 dark:bg-violet-400/10 dark:text-violet-300 dark:ring-violet-400/20">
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
