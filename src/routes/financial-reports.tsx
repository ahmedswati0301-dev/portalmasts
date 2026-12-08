import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartNoAxesCombined,
  CircleAlert,
  Download,
  Files,
  ReceiptText,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinancialDocuments, useFinancials, useSettings } from "@/hooks/use-data";
import {
  costVsRevenue,
  customerSales,
  itemProfitability,
  monthlyRevenue,
  vatSummary,
} from "@/services/financialReports";
import {
  documentTotals,
  formatLongDate,
  formatMoney,
  formatMonth,
  financialProfit,
  pnlByMonth,
  pnlSummary,
  todayIso,
} from "@/services/calc";
import { DOC_ROUTES, type DocumentRecord } from "@/types";

export const Route = createFileRoute("/financial-reports")({
  head: () => ({ meta: [{ title: "Financial Reports — Document Studio" }] }),
  component: FinancialReportsPage,
});

type RangeMode = "month" | "year" | "custom" | "all";

function periodLabel(mode: RangeMode, month: string, year: string, from: string, to: string) {
  if (mode === "month") return formatMonth(month);
  if (mode === "year") return year;
  if (mode === "custom") return `${from || "Beginning"} – ${to || "Today"}`;
  return "All time";
}

function matchesPeriod(
  invoice: Pick<DocumentRecord, "date">,
  mode: RangeMode,
  month: string,
  year: string,
  from: string,
  to: string,
) {
  if (mode === "month") return invoice.date.slice(0, 7) === month;
  if (mode === "year") return invoice.date.slice(0, 4) === year;
  if (mode === "custom") return (!from || invoice.date >= from) && (!to || invoice.date <= to);
  return true;
}

function FinancialReportsPage() {
  const financialDocuments = useFinancialDocuments();
  const financials = useFinancials();
  const settings = useSettings();
  const [mode, setMode] = useState<RangeMode>("month");
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [year, setYear] = useState(() => todayIso().slice(0, 4));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const all = financialDocuments.data ?? [];
  const records = all.filter((invoice) => matchesPeriod(invoice, mode, month, year, from, to));
  const allFinancialEntries = financials.data ?? [];
  const financialEntries = allFinancialEntries.filter((entry) =>
    matchesPeriod(entry, mode, month, year, from, to),
  );
  const manualRecordCount = financialEntries.filter(
    (entry) => entry.source === "profit_loss_record",
  ).length;
  const finalizedRecordCount = financialEntries.filter(
    (entry) => entry.source === "tax_invoice",
  ).length;
  const combinedSummary = pnlSummary(financialEntries);
  const combinedByMonth = pnlByMonth(financialEntries);
  const allMonths = monthlyRevenue(all);
  const comparisons = new Map(allMonths.map((row) => [row.month, row]));
  const revenueMonths = monthlyRevenue(records)
    .map((row) => ({
      ...row,
      previousRevenue: comparisons.get(row.month)?.previousRevenue ?? 0,
      changePercent: mode === "custom" ? null : (comparisons.get(row.month)?.changePercent ?? null),
    }))
    .filter((row) => {
      if (mode === "month") return row.month === month;
      if (mode === "year") return row.month.startsWith(year);
      return true;
    });
  const monthlyVat = revenueMonths;
  const vatRows = vatSummary(records);
  const customers = customerSales(records);
  const items = itemProfitability(records);
  const costs = costVsRevenue(records);
  const currency = settings.data?.currency ?? "AED";
  const revenue = records.reduce((sum, invoice) => sum + documentTotals(invoice).subtotal, 0);
  const vat = records.reduce((sum, invoice) => sum + documentTotals(invoice).vat, 0);
  const total = records.reduce((sum, invoice) => sum + documentTotals(invoice).total, 0);
  const cost = records.reduce((sum, invoice) => sum + invoice.costBeforeVat, 0);
  const profit = revenue - cost;
  const margin = revenue ? (profit / revenue) * 100 : 0;
  const period = periodLabel(mode, month, year, from, to);
  const currentMonth = todayIso().slice(0, 7);
  const viewingCurrentMonth = mode === "month" && month === currentMonth;
  const vatIncomplete = combinedSummary.vat === null;
  const lossRecorded = combinedSummary.profit < 0;

  return (
    <div className="space-y-6">
      <PageTitle icon={ChartNoAxesCombined}>Financial Reports</PageTitle>
      {financialDocuments.isLoading && (
        <p className="text-sm text-muted-foreground">Loading finalized Supabase invoices…</p>
      )}
      {financialDocuments.isError && (
        <p role="alert" className="text-sm text-destructive">
          {financialDocuments.error.message}
        </p>
      )}
      {financials.isError && (
        <p role="alert" className="text-sm text-destructive">
          {financials.error.message}
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Reporting period" htmlFor="report-mode">
            <select
              id="report-mode"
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
            <Field label="Month" htmlFor="report-month">
              <Input
                id="report-month"
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </Field>
          )}
          {mode === "year" && (
            <Field label="Year" htmlFor="report-year">
              <Input
                id="report-year"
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
              <Field label="From" htmlFor="report-from">
                <Input
                  id="report-from"
                  type="date"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </Field>
              <Field label="To" htmlFor="report-to">
                <Input
                  id="report-to"
                  type="date"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </Field>
            </>
          )}
        </div>
        <Button asChild variant="outline">
          <Link to="/exports">
            <Download /> Open Export Center
          </Link>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {period} · {combinedSummary.count} financial record
        {combinedSummary.count === 1 ? "" : "s"} · {records.length} finalized Tax Invoice
        {records.length === 1 ? "" : "s"} · {currency}
      </p>

      <SectionCard
        title={`Combined Profit & Loss · ${period}`}
        className="overflow-hidden rounded-xl"
      >
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300/80 bg-gradient-to-r from-amber-100/90 via-amber-50/80 to-card px-4 py-4 shadow-sm shadow-amber-950/5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm shadow-amber-700/20">
            <ChartNoAxesCombined className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
            <p className="min-w-[220px] flex-1 text-sm leading-6 text-muted-foreground">
              Combines standalone internal P&amp;L records with finalized Tax Invoices. Manual
              records do not contain output VAT, so their VAT is not included in VAT-specific
              registers below.
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-100">
                {manualRecordCount} manual P&amp;L
              </span>
              <span className="rounded-full border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-950 dark:border-orange-400/35 dark:bg-orange-400/15 dark:text-orange-100">
                {finalizedRecordCount} finalized invoices
              </span>
            </div>
          </div>
        </div>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article className="group relative min-h-[142px] overflow-hidden rounded-xl border border-amber-300/80 border-t-4 border-t-amber-500 bg-gradient-to-br from-amber-100/90 via-amber-50/70 to-card p-4 shadow-md shadow-amber-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-amber-400/35 dark:border-t-amber-400 dark:from-amber-400/[0.14]">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Invoice amount
              </p>
              <span className="grid size-9 place-items-center rounded-lg bg-amber-500 text-white shadow-sm shadow-amber-700/20 dark:bg-amber-400 dark:text-amber-950">
                <ReceiptText className="size-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
              {formatMoney(combinedSummary.invoiceAmount, currency)}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
              Combined manual P&amp;L and finalized invoice value
            </p>
          </article>
          <article className="group relative min-h-[142px] overflow-hidden rounded-xl border border-sky-300/80 border-t-4 border-t-sky-500 bg-gradient-to-br from-sky-100/90 via-sky-50/70 to-card p-4 shadow-md shadow-sky-950/5 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-sky-400/35 dark:border-t-sky-400 dark:from-sky-400/[0.14]">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Financial records
              </p>
              <span className="grid size-9 place-items-center rounded-lg bg-sky-500 text-white shadow-sm shadow-sky-700/20 dark:bg-sky-400 dark:text-sky-950">
                <Files className="size-4" />
              </span>
            </div>
            <p className="mt-3 font-display text-[25px] font-semibold leading-none text-navy">
              {combinedSummary.count}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
              {manualRecordCount} manual P&amp;L · {finalizedRecordCount} finalized Tax Invoices
            </p>
          </article>
          <article
            className={`group relative min-h-[142px] overflow-hidden rounded-xl border p-4 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${
              vatIncomplete
                ? "border-orange-300/80 border-t-4 border-t-orange-500 bg-gradient-to-br from-orange-100/90 via-orange-50/70 to-card shadow-orange-950/5 dark:border-orange-400/35 dark:border-t-orange-400 dark:from-orange-400/[0.14]"
                : "border-emerald-300/80 border-t-4 border-t-emerald-500 bg-gradient-to-br from-emerald-100/90 via-emerald-50/70 to-card shadow-emerald-950/5 dark:border-emerald-400/35 dark:border-t-emerald-400 dark:from-emerald-400/[0.14]"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Recorded output VAT
              </p>
              <span
                className={`grid size-9 place-items-center rounded-lg ${
                  vatIncomplete
                    ? "bg-orange-500 text-white shadow-sm shadow-orange-700/20 dark:bg-orange-400 dark:text-orange-950"
                    : "bg-emerald-600 text-white shadow-sm shadow-emerald-700/20 dark:bg-emerald-400 dark:text-emerald-950"
                }`}
              >
                {vatIncomplete ? (
                  <CircleAlert className="size-4" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
              </span>
            </div>
            <p
              className={`mt-3 font-display text-[25px] font-semibold leading-none ${
                vatIncomplete ? "text-orange-700 dark:text-orange-300" : "text-navy"
              }`}
            >
              {combinedSummary.vat === null
                ? "Incomplete"
                : formatMoney(combinedSummary.vat, currency)}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
              {vatIncomplete
                ? "Manual P&L records do not include output VAT"
                : "Recorded output VAT for this period"}
            </p>
          </article>
          <article
            className={`group relative min-h-[142px] overflow-hidden rounded-xl border p-4 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${
              lossRecorded
                ? "border-rose-300/80 border-t-4 border-t-rose-500 bg-gradient-to-br from-rose-100/90 via-rose-50/70 to-card shadow-rose-950/5 dark:border-rose-400/35 dark:border-t-rose-400 dark:from-rose-400/[0.14]"
                : "border-teal-300/80 border-t-4 border-t-teal-500 bg-gradient-to-br from-teal-100/90 via-teal-50/70 to-card shadow-teal-950/5 dark:border-teal-400/35 dark:border-t-teal-400 dark:from-teal-400/[0.14]"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Profit / loss
              </p>
              <span
                className={`grid size-9 place-items-center rounded-lg ${
                  lossRecorded
                    ? "bg-rose-500 text-white shadow-sm shadow-rose-700/20 dark:bg-rose-400 dark:text-rose-950"
                    : "bg-teal-600 text-white shadow-sm shadow-teal-700/20 dark:bg-teal-400 dark:text-teal-950"
                }`}
              >
                {lossRecorded ? (
                  <TrendingDown className="size-4" />
                ) : (
                  <TrendingUp className="size-4" />
                )}
              </span>
            </div>
            <p
              className={`mt-3 font-display text-[25px] font-semibold leading-none ${
                lossRecorded
                  ? "text-rose-700 dark:text-rose-300"
                  : "text-teal-700 dark:text-teal-300"
              }`}
            >
              {formatMoney(combinedSummary.profit, currency)}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
              {combinedSummary.margin.toFixed(2)}% margin on invoice amount
            </p>
          </article>
        </div>
        {financials.isLoading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Loading combined financial records…
          </p>
        ) : financialEntries.length === 0 ? (
          <div className="relative overflow-hidden rounded-2xl border border-dashed border-blue-200/80 bg-gradient-to-br from-blue-50/80 via-card to-slate-50/70 px-5 py-7 text-center shadow-inner dark:border-blue-400/20 dark:from-blue-400/[0.06] dark:to-card">
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
              <ChartNoAxesCombined className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-navy">
              No financial records match {period}
            </p>
            <p className="mx-auto mt-1 max-w-xl text-xs leading-5 text-muted-foreground">
              Try another reporting period, or open Profit &amp; Loss to review and add internal
              records.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <span className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                {manualRecordCount} manual P&amp;L records
              </span>
              <span className="rounded-full border border-border/70 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                {finalizedRecordCount} finalized tax invoices
              </span>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {!viewingCurrentMonth && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMode("month");
                    setMonth(currentMonth);
                  }}
                >
                  View current month
                </Button>
              )}
              <Button asChild size="sm">
                <Link to="/profit-loss">Open Profit &amp; Loss</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <h3 className="mb-2 font-semibold">Month-wise totals</h3>
            <div className="app-table-scroll overflow-x-auto">
              <table className="mb-6 w-full min-w-[780px] text-sm">
                <thead className="bg-navy text-left text-navy-foreground">
                  <tr>
                    {[
                      "Month",
                      "Records",
                      "Invoice amount",
                      "Cost amount",
                      "Output VAT",
                      "Profit / loss",
                      "Margin",
                    ].map((item) => (
                      <th key={item} className="px-3 py-2.5 font-semibold">
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {combinedByMonth.map((row) => (
                    <tr key={row.month} className="border-b border-border">
                      <td className="px-3 py-2.5 font-medium">{formatMonth(row.month)}</td>
                      <td className="px-3 py-2.5">{row.count}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(row.invoiceAmount, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(row.costBeforeVat, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {row.vat === null
                          ? "Not recorded for all entries"
                          : formatMoney(row.vat, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(row.profit, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">{row.margin.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3 className="mb-2 font-semibold">Financial record details</h3>
            <div className="app-table-scroll overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-navy text-left text-navy-foreground">
                  <tr>
                    {[
                      "Date",
                      "Invoice",
                      "Customer",
                      "Source",
                      "Invoice amount",
                      "Cost amount",
                      "Profit / loss",
                    ].map((item) => (
                      <th key={item} className="px-3 py-2.5 font-semibold">
                        {item}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {financialEntries.map((entry) => (
                    <tr key={`${entry.source}-${entry.id}`} className="border-b border-border">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {formatLongDate(entry.date)}
                      </td>
                      <td className="px-3 py-2.5 font-semibold">{entry.invoiceNo}</td>
                      <td className="px-3 py-2.5">{entry.customer}</td>
                      <td className="px-3 py-2.5">
                        {entry.source === "tax_invoice" ? "Tax Invoice" : "Manual P&L"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(entry.invoiceAmount, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(entry.costBeforeVat, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(financialProfit(entry), currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SectionCard>

      {financialDocuments.data?.length === 0 && !financialDocuments.isLoading ? (
        <SectionCard>
          <EmptyState>
            No finalized tax invoices are available. Financial reports only include actual finalized
            Supabase invoices.
          </EmptyState>
        </SectionCard>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Sales before VAT" value={formatMoney(revenue, currency)} />
            <StatCard label="Finalized invoices" value={String(records.length)} />
            <StatCard label="VAT collected" value={formatMoney(vat, currency)} />
            <StatCard
              label="VAT at 5%"
              value={formatMoney(
                vatRows.filter((row) => row.vatRate === 5).reduce((sum, row) => sum + row.vat, 0),
                currency,
              )}
            />
            <StatCard label="Grand total" value={formatMoney(total, currency)} />
            <StatCard label="Cost before VAT" value={formatMoney(cost, currency)} />
            <StatCard
              label="Gross profit"
              value={formatMoney(profit, currency)}
              tone={profit < 0 ? "bad" : "good"}
            />
            <StatCard
              label="Profit margin"
              value={`${margin.toFixed(2)}%`}
              tone={margin < 0 ? "bad" : "good"}
            />
            <StatCard label="Customers" value={String(customers.length)} />
          </div>

          <SectionCard title="A. Monthly Revenue">
            {revenueMonths.length === 0 ? (
              <EmptyState>No finalized invoices in this reporting period.</EmptyState>
            ) : (
              <div className="app-table-scroll overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      {[
                        "Month",
                        "Finalized invoices",
                        "Revenue before VAT",
                        "VAT amount",
                        "Grand total",
                        "MoM comparison",
                      ].map((item) => (
                        <th key={item} className="px-3 py-2.5 font-semibold">
                          {item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {revenueMonths.map((row) => (
                      <tr key={row.month} className="border-b border-border">
                        <td className="px-3 py-2.5 font-semibold">{formatMonth(row.month)}</td>
                        <td className="px-3 py-2.5">{row.invoiceCount}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.revenue, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatMoney(row.vat, currency)}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.grandTotal, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {row.changePercent === null ? "—" : `${row.changePercent.toFixed(2)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {revenueMonths.length > 0 && (
              <div className="mt-5 h-[300px] rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={revenueMonths}
                    margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                    barCategoryGap="28%"
                  >
                    <CartesianGrid
                      strokeDasharray="4 6"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.75}
                    />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tickMargin={10}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: string) =>
                        formatMonth(value).replace(/(\w{3})\w* (\d+)/, "$1 $2")
                      }
                    />
                    <YAxis
                      yAxisId="revenue"
                      width={58}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) =>
                        value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
                      }
                    />
                    <YAxis
                      yAxisId="vat"
                      orientation="right"
                      width={48}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) =>
                        value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
                      }
                    />
                    <Tooltip
                      formatter={(value: number) => formatMoney(value, currency)}
                      labelFormatter={(value) => formatMonth(String(value))}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        color: "var(--foreground)",
                        borderRadius: 12,
                        padding: "10px 12px",
                        boxShadow: "0 12px 30px oklch(0.08 0.03 260 / 22%)",
                      }}
                      labelStyle={{ color: "var(--foreground)" }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="circle"
                      wrapperStyle={{ paddingBottom: 12, fontSize: 12 }}
                    />
                    <Bar
                      yAxisId="revenue"
                      dataKey="revenue"
                      name="Revenue before VAT"
                      fill="var(--primary)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={38}
                    />
                    <Line
                      yAxisId="vat"
                      dataKey="vat"
                      name="VAT collected"
                      type="monotone"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "var(--card)", stroke: "var(--chart-1)", strokeWidth: 2 }}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          <SectionCard title="B. VAT Summary">
            <p className="mb-3 text-sm text-muted-foreground">
              VAT is calculated from invoice line totals and each invoice’s recorded VAT rate.
              Taxable sales are pre-VAT invoice subtotals.
            </p>
            {vatRows.length === 0 ? (
              <EmptyState>No VAT records for this period.</EmptyState>
            ) : (
              <>
                <p className="mb-3 text-sm font-semibold">
                  Taxable sales:{" "}
                  {formatMoney(
                    vatRows.reduce((sum, row) => sum + row.taxableSales, 0),
                    currency,
                  )}{" "}
                  · VAT collected:{" "}
                  {formatMoney(
                    vatRows.reduce((sum, row) => sum + row.vat, 0),
                    currency,
                  )}
                </p>
                <div className="app-table-scroll overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="bg-navy text-left text-navy-foreground">
                      <tr>
                        {[
                          "Invoice",
                          "Date",
                          "Customer",
                          "Taxable sales",
                          "VAT rate",
                          "VAT collected",
                          "Total",
                        ].map((item) => (
                          <th key={item} className="px-3 py-2.5 font-semibold">
                            {item}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {vatRows.map((row) => {
                        const invoice = records.find((item) => item.number === row.number);
                        return (
                          <tr key={`${row.number}-${row.date}`} className="border-b border-border">
                            <td className="px-3 py-2.5 font-semibold">
                              {invoice ? (
                                <Link
                                  className="text-primary underline-offset-4 hover:underline"
                                  to={DOC_ROUTES.tax_invoice}
                                  search={{ id: invoice.id }}
                                >
                                  {row.number}
                                </Link>
                              ) : (
                                row.number
                              )}
                            </td>
                            <td className="px-3 py-2.5">{formatLongDate(row.date)}</td>
                            <td className="px-3 py-2.5">{row.customer}</td>
                            <td className="px-3 py-2.5 text-right">
                              {formatMoney(row.taxableSales, currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right">{row.vatRate}%</td>
                            <td className="px-3 py-2.5 text-right">
                              {formatMoney(row.vat, currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {formatMoney(row.total, currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <SectionCard title="VAT by month">
                    {monthlyVat.length === 0 ? (
                      <EmptyState>No VAT data.</EmptyState>
                    ) : (
                      monthlyVat.map((row) => (
                        <p key={row.month} className="flex justify-between border-b py-2 text-sm">
                          <span>{formatMonth(row.month)}</span>
                          <strong>{formatMoney(row.vat, currency)}</strong>
                        </p>
                      ))
                    )}
                  </SectionCard>
                </div>
              </>
            )}
          </SectionCard>

          <SectionCard title="C. Customer-wise Sales">
            {customers.length === 0 ? (
              <EmptyState>No customer sales for this period.</EmptyState>
            ) : (
              <div className="app-table-scroll overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      {[
                        "Rank",
                        "Customer",
                        "Invoices",
                        "Sales before VAT",
                        "VAT amount",
                        "Total revenue",
                      ].map((item) => (
                        <th key={item} className="px-3 py-2.5 font-semibold">
                          {item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((row, index) => (
                      <tr key={row.customer} className="border-b border-border">
                        <td className="px-3 py-2.5">{index + 1}</td>
                        <td className="px-3 py-2.5 font-medium">{row.customer}</td>
                        <td className="px-3 py-2.5">{row.invoiceCount}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.sales, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">{formatMoney(row.vat, currency)}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.revenue, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="D. Item-wise Profitability">
            <p className="mb-3 text-sm text-muted-foreground">
              Item cost and profit are shown only when unit cost was recorded for every sold
              instance of that item. Unknown costs are not estimated.
            </p>
            {items.length === 0 ? (
              <EmptyState>No invoice items are available for this period.</EmptyState>
            ) : (
              <div className="app-table-scroll overflow-x-auto">
                <table className="w-full min-w-[880px] text-sm">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      {[
                        "Item code",
                        "Description",
                        "Quantity sold",
                        "Selling value",
                        "Total cost",
                        "Total profit",
                        "Margin",
                      ].map((item) => (
                        <th key={item} className="px-3 py-2.5 font-semibold">
                          {item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={`${row.code}-${row.description}`} className="border-b border-border">
                        <td className="px-3 py-2.5">{row.code}</td>
                        <td className="px-3 py-2.5">{row.description}</td>
                        <td className="px-3 py-2.5 text-right">{row.quantity}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.sellingValue, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {row.cost === null ? "Not recorded" : formatMoney(row.cost, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {row.profit === null ? "Not recorded" : formatMoney(row.profit, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {row.margin === null ? "—" : `${row.margin.toFixed(2)}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="E. Cost vs Revenue">
            <p className="mb-3 text-sm text-muted-foreground">
              Cost is invoice-level cost before VAT recorded in Supabase; gross profit is revenue
              before VAT less that cost.
            </p>
            {costs.length === 0 ? (
              <EmptyState>No cost and revenue records for this period.</EmptyState>
            ) : (
              <div className="app-table-scroll overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      {[
                        "Month",
                        "Revenue before VAT",
                        "Cost before VAT",
                        "Gross profit",
                        "Profit margin",
                      ].map((item) => (
                        <th key={item} className="px-3 py-2.5 font-semibold">
                          {item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {costs.map((row) => (
                      <tr key={row.month} className="border-b border-border">
                        <td className="px-3 py-2.5 font-medium">{formatMonth(row.month)}</td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.revenue, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.cost, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {formatMoney(row.profit, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right">{row.margin.toFixed(2)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {costs.length > 0 && (
              <div className="mt-5 h-[320px] rounded-xl border border-border/60 bg-muted/20 p-3 sm:p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={costs}
                    margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
                    barCategoryGap="28%"
                  >
                    <CartesianGrid
                      strokeDasharray="4 6"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.75}
                    />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tickMargin={10}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: string) =>
                        formatMonth(value).replace(/(\w{3})\w* (\d+)/, "$1 $2")
                      }
                    />
                    <YAxis
                      yAxisId="amount"
                      width={58}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) =>
                        value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
                      }
                    />
                    <YAxis
                      yAxisId="margin"
                      orientation="right"
                      width={48}
                      axisLine={false}
                      tickLine={false}
                      tickMargin={8}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      tickFormatter={(value: number) => `${value}%`}
                    />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Profit margin"
                          ? [`${Number(value).toFixed(2)}%`, name]
                          : [formatMoney(Number(value), currency), name]
                      }
                      labelFormatter={(value) => formatMonth(String(value))}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        color: "var(--foreground)",
                        borderRadius: 12,
                        padding: "10px 12px",
                        boxShadow: "0 12px 30px oklch(0.08 0.03 260 / 22%)",
                      }}
                      labelStyle={{ color: "var(--foreground)" }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="circle"
                      wrapperStyle={{ paddingBottom: 12, fontSize: 12 }}
                    />
                    <ReferenceLine y={0} yAxisId="amount" stroke="var(--border)" />
                    <Bar
                      yAxisId="amount"
                      dataKey="revenue"
                      name="Revenue before VAT"
                      fill="var(--primary)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={34}
                    />
                    <Bar
                      yAxisId="amount"
                      dataKey="cost"
                      name="Cost before VAT"
                      fill="var(--chart-4)"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={34}
                    />
                    <Line
                      yAxisId="amount"
                      dataKey="profit"
                      name="Gross profit"
                      type="monotone"
                      stroke="var(--success)"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "var(--card)", stroke: "var(--success)", strokeWidth: 2 }}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                    <Line
                      yAxisId="margin"
                      dataKey="margin"
                      name="Profit margin"
                      type="monotone"
                      stroke="var(--chart-2)"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
