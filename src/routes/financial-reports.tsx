import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartNoAxesCombined, Download } from "lucide-react";
import { useState } from "react";
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinancialDocuments, useSettings } from "@/hooks/use-data";
import {
  costVsRevenue,
  customerSales,
  itemProfitability,
  monthlyRevenue,
  vatSummary,
} from "@/services/financialReports";
import { documentTotals, formatLongDate, formatMoney, formatMonth } from "@/services/calc";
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
  invoice: DocumentRecord,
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
  const settings = useSettings();
  const [mode, setMode] = useState<RangeMode>("month");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const all = financialDocuments.data ?? [];
  const records = all.filter((invoice) => matchesPeriod(invoice, mode, month, year, from, to));
  const allMonths = monthlyRevenue(all);
  const comparisons = new Map(allMonths.map((row) => [row.month, row]));
  const revenueMonths = monthlyRevenue(records)
    .map((row) => ({
      ...row,
      previousRevenue: comparisons.get(row.month)?.previousRevenue ?? 0,
      changePercent: comparisons.get(row.month)?.changePercent ?? null,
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
        {period} · {records.length} finalized invoice{records.length === 1 ? "" : "s"} · {currency}
      </p>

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
              <div className="overflow-x-auto">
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
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueMonths}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="month"
                      tickFormatter={(value: string) => formatMonth(value).split(" ")[0] ?? value}
                    />
                    <YAxis />
                    <Tooltip
                      formatter={(value: number) => formatMoney(value, currency)}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        color: "var(--foreground)",
                      }}
                      labelStyle={{ color: "var(--foreground)" }}
                    />
                    <Bar
                      dataKey="revenue"
                      name="Revenue before VAT"
                      fill="var(--primary)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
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
                <div className="overflow-x-auto">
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
              <div className="overflow-x-auto">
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
              <div className="overflow-x-auto">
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
              <div className="overflow-x-auto">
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
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={costs}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis
                      dataKey="month"
                      tickFormatter={(value: string) => formatMonth(value).split(" ")[0] ?? value}
                    />
                    <YAxis />
                    <Tooltip
                      formatter={(value: number) => formatMoney(value, currency)}
                      contentStyle={{
                        backgroundColor: "var(--card)",
                        borderColor: "var(--border)",
                        color: "var(--foreground)",
                      }}
                      labelStyle={{ color: "var(--foreground)" }}
                    />
                    <Legend />
                    <Bar
                      dataKey="revenue"
                      name="Revenue before VAT"
                      fill="var(--primary)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="cost"
                      name="Cost before VAT"
                      fill="var(--chart-4)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
