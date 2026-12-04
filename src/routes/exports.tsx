import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAllDocuments, useSettings } from "@/hooks/use-data";
import {
  buildDocumentRegisterWorkbook,
  buildFinancialWorkbook,
  buildInvoiceWorkbook,
  type FinancialSheetName,
} from "@/services/excel/export-financial";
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
  record: DocumentRecord,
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
      <PageTitle icon={Download}>Export Center</PageTitle>
      {allDocuments.isError && (
        <p role="alert" className="text-sm text-destructive">
          {allDocuments.error.message}
        </p>
      )}
      <SectionCard title="Reporting period">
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
            {visibleDocuments.length} saved document(s) · {filteredInvoices.length} finalized
            invoice(s) · {currency}
          </p>
        </div>
      </SectionCard>

      <SectionCard title="Financial report exports">
        <p className="mb-4 text-sm text-muted-foreground">
          Financial exports use finalized Supabase tax invoices only. Draft and cancelled invoices
          are excluded.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void runExport(`financial-reports-${period}.xlsx`, (company) =>
                buildFinancialWorkbook(filteredInvoices, company, period),
              )
            }
          >
            <FileSpreadsheet /> Financial Reports workbook
          </Button>
          <Button
            variant="outline"
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void runExport(`tax-invoices-${period}.xlsx`, (company) =>
                buildInvoiceWorkbook(filteredInvoices, company, period),
              )
            }
          >
            <FileSpreadsheet /> Finalized Tax Invoices Excel
          </Button>
          <Button
            variant="outline"
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void exportFinancial(
                ["Executive Summary", "Customer Sales"],
                `customer-sales-${period}.xlsx`,
              )
            }
          >
            <FileSpreadsheet /> Customer Sales
          </Button>
          <Button
            variant="outline"
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void exportFinancial(
                ["Executive Summary", "VAT Summary"],
                `vat-report-${period}.xlsx`,
              )
            }
          >
            <FileSpreadsheet /> VAT Report
          </Button>
          <Button
            variant="outline"
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void exportFinancial(
                ["Executive Summary", "Cost vs Revenue", "Invoice Details"],
                `profit-loss-${period}.xlsx`,
              )
            }
          >
            <FileSpreadsheet /> Profit &amp; Loss
          </Button>
          <Button
            variant="outline"
            disabled={exporting || allDocuments.isLoading}
            onClick={() =>
              void runExport(`financial-report-${period}.pdf`, (company) =>
                buildFinancialReportPdf(filteredInvoices, company, period),
              )
            }
          >
            <FileText /> PDF summary
          </Button>
        </div>
      </SectionCard>

      <SectionCard title={`Export selected document data (${selectedDocuments.length} selected)`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Selection respects the date filter. Internal cost prices are not included in this
            document register.
          </p>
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
          <div className="overflow-x-auto">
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
