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
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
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
        <StatCard
          label="Reporting period"
          value={
            mode === "all"
              ? "All time"
              : mode === "month"
                ? month
                : mode === "year"
                  ? year
                  : "Custom"
          }
        />
        <StatCard label="Saved documents" value={String(visibleDocuments.length)} />
        <StatCard label="Finalized invoices" value={String(filteredInvoices.length)} />
        <StatCard label="Internal P&L records" value={String(internalPnlCount)} />
      </div>

      <SectionCard title="Reporting period">
        <div className="mb-4 flex items-start gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
          <CalendarRange className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <p className="text-sm font-semibold text-foreground">
              Choose the records included in every report
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              This date scope applies to financial exports and the selected-document register.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Date filter" htmlFor="export-mode">
            <select
              id="export-mode"
              className="h-9 rounded-md border border-input bg-card px-3 text-sm"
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
            <Field label="Month" htmlFor="export-month">
              <Input
                id="export-month"
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </Field>
          )}
          {mode === "year" && (
            <Field label="Year" htmlFor="export-year">
              <Input
                id="export-year"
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
              <Field label="From" htmlFor="export-from">
                <Input
                  id="export-from"
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </Field>
              <Field label="To" htmlFor="export-to">
                <Input
                  id="export-to"
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </Field>
            </>
          )}
          <p className="pb-2 text-sm text-muted-foreground">
            {visibleDocuments.length} saved document(s) · {filteredInvoices.length} finalized Tax
            Invoice(s) · {internalPnlCount} internal P&amp;L record(s) · {currency}
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Financial report exports">
        <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-4">
            <ReceiptText className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold">Invoice-led reports</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                VAT, customer and tax invoice reports use finalized Supabase invoices only.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-4">
            <TrendingUp className="mt-0.5 size-5 shrink-0 text-success" />
            <div>
              <p className="text-sm font-semibold">Combined performance</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Profit &amp; Loss combines finalized invoices with standalone internal records.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-md border border-border bg-muted/30 p-4 md:col-span-2 xl:col-span-1">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-navy" />
            <div>
              <p className="text-sm font-semibold">Clean audit scope</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Draft and cancelled invoices are automatically excluded from financial registers.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-primary/15 text-primary">
                <FileSpreadsheet className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Excel workbook
              </span>
            </div>
            <h3 className="font-semibold">Complete financial reports</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              Executive summary, VAT, customer sales and profitability sheets.
            </p>
            <Button
              className="mt-4 w-full"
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

          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-navy/10 text-navy">
                <Landmark className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Tax register
              </span>
            </div>
            <h3 className="font-semibold">Finalized tax invoices</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              Export an invoice-level register suitable for VAT review and accounting.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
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

          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-success/10 text-success">
                <Users className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Sales analysis
              </span>
            </div>
            <h3 className="font-semibold">Customer sales</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              Review revenue, VAT and sales performance grouped by customer.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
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

          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-primary/15 text-primary">
                <ReceiptText className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Tax summary
              </span>
            </div>
            <h3 className="font-semibold">VAT report</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              Download the VAT summary and executive totals for filing support.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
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

          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-success/10 text-success">
                <TrendingUp className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Management report
              </span>
            </div>
            <h3 className="font-semibold">Profit &amp; Loss</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              Combine invoice revenue with internal costs and expense records.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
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

          <article className="rounded-md border border-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-md bg-navy/10 text-navy">
                <FileText className="size-5" />
              </div>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                PDF document
              </span>
            </div>
            <h3 className="font-semibold">Financial summary</h3>
            <p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">
              A shareable PDF overview of key totals and reporting scope.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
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
