import { createFileRoute } from "@tanstack/react-router";
import { ChartNoAxesCombined, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { EmptyState, Field, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinancials, useSettings } from "@/hooks/use-data";
import {
  formatLongDate,
  formatMoney,
  formatMonth,
  financialProfit,
  invoiceVat,
  monthKey,
  pnlByMonth,
  pnlSummary,
  todayIso,
} from "@/services/calc";
import { buildPnlWorkbook } from "@/services/excel/export-pnl";
import { downloadBlob } from "@/services/pdf/generate";
import { ProfitLossRecords } from "@/components/finance/ProfitLossRecords";

export const Route = createFileRoute("/profit-loss")({
  head: () => ({
    meta: [
      { title: "Profit & Loss — Document Studio" },
      {
        name: "description",
        content:
          "Invoice amounts, costs, VAT, profit and margin by month, with charts and an Excel download.",
      },
      { property: "og:title", content: "Profit & Loss — Document Studio" },
      {
        property: "og:description",
        content: "Invoice amounts, costs, VAT, profit and margin by month.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfitLossPage,
});

function shiftMonth(key: string, by: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y ?? 2000, (m ?? 1) - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function ProfitLossPage() {
  const financials = useFinancials();
  const settings = useSettings();
  const [month, setMonth] = useState(() => monthKey(todayIso()));
  const [allTime, setAllTime] = useState(false);

  const currency = settings.data?.currency ?? "AED";
  const all = financials.data ?? [];
  const rows = (allTime ? all : all.filter((r) => monthKey(r.date) === month)).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const summary = pnlSummary(rows);
  const period = allTime ? "All time" : formatMonth(month);
  const history = pnlByMonth(all).map((m) => ({
    name: formatMonth(m.month).replace(/(\w{3})\w* (\d+)/, "$1 $2"),
    fullMonth: formatMonth(m.month),
    Records: m.count,
    "Invoice amount": m.invoiceAmount,
    "Output VAT": m.vat,
    "Cost before VAT": m.costBeforeVat,
    "Profit / loss": m.profit,
    "Margin %": m.margin,
  }));
  const split = [
    { name: "Cost before VAT", value: summary.costBeforeVat, color: "var(--primary)" },
    {
      name: summary.profit >= 0 ? "Profit" : "Loss",
      value: Math.abs(summary.profit),
      color: summary.profit >= 0 ? "var(--success)" : "var(--destructive)",
    },
  ];
  const mixTotal = split.reduce((sum, item) => sum + item.value, 0);

  const exportExcel = async () => {
    try {
      if (!settings.data) throw new Error("Company settings are not ready. Try again in a moment.");
      downloadBlob(
        await buildPnlWorkbook(rows, period, currency, settings.data),
        `profit-loss-${allTime ? "all-time" : month}.xlsx`,
      );
    } catch {
      toast.error("The Excel file could not be created. Please try again.");
    }
  };

  return (
    <div className="space-y-6">
      <PageTitle icon={ChartNoAxesCombined}>Profit &amp; Loss Analytics</PageTitle>

      {financials.isLoading && (
        <p className="text-sm text-muted-foreground">Loading combined financial records…</p>
      )}
      {financials.isError && (
        <p role="alert" className="text-sm text-destructive">
          {financials.error.message}
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Reporting month" htmlFor="pnl-month">
            <Input
              id="pnl-month"
              type="month"
              className="w-44 bg-card"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  setMonth(e.target.value);
                  setAllTime(false);
                }
              }}
            />
          </Field>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous month"
            onClick={() => {
              setMonth(shiftMonth(month, -1));
              setAllTime(false);
            }}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next month"
            onClick={() => {
              setMonth(shiftMonth(month, 1));
              setAllTime(false);
            }}
          >
            <ChevronRight />
          </Button>
          <Button
            variant={allTime ? "outline" : "secondary"}
            onClick={() => {
              setMonth(monthKey(todayIso()));
              setAllTime(false);
            }}
          >
            Current Month
          </Button>
          <Button variant={allTime ? "secondary" : "outline"} onClick={() => setAllTime(true)}>
            All Time
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportExcel}>
            <Download /> Download Excel
          </Button>
        </div>
      </div>

      <div className="flex justify-between text-sm text-muted-foreground">
        <span>{period}</span>
        <span>
          {summary.count} financial record{summary.count === 1 ? "" : "s"} · {currency}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total invoice amount"
          value={formatMoney(summary.invoiceAmount, currency)}
        />
        <StatCard
          label="Cost before VAT"
          value={formatMoney(summary.costBeforeVat, currency)}
        />
        <StatCard
          label="Output VAT"
          value={
            summary.vat === null
              ? "Not recorded for all entries"
              : formatMoney(summary.vat, currency)
          }
        />
        <StatCard
          label="Total cost including VAT"
          value={
            summary.costInclVat === null
              ? "Not recorded"
              : formatMoney(summary.costInclVat, currency)
          }
        />
        <StatCard
          label="Total profit / loss"
          value={formatMoney(summary.profit, currency)}
          tone={summary.profit < 0 ? "bad" : "good"}
        />
        <StatCard
          label="Overall profit margin"
          value={`${summary.margin.toFixed(2)}%`}
          tone={summary.margin < 0 ? "bad" : "good"}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        This ledger combines finalized Tax Invoices with standalone Profit &amp; Loss entries.
        Cost before VAT excludes input VAT. Total profit includes input VAT only when recorded,
        and overall profit margin is total profit divided by invoice amount.
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SectionCard title="Revenue, Cost & Margin Trend">
          <p className="mb-3 text-xs text-muted-foreground">
            Compare invoice amounts, costs, profit or loss, and margin by month. Hover over a month
            for its full breakdown.
          </p>
          {history.length === 0 ? (
            <EmptyState>No invoices yet.</EmptyState>
          ) : (
            <div className="h-[390px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={history}
                  margin={{ top: 16, right: 8, left: 0, bottom: 4 }}
                  barCategoryGap="18%"
                >
                  <CartesianGrid
                    strokeDasharray="4 6"
                    vertical={false}
                    stroke="var(--border)"
                    strokeOpacity={0.75}
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickMargin={10}
                  />
                  <YAxis
                    yAxisId="left"
                    width={58}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickMargin={8}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    width={42}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    tickMargin={8}
                    tickFormatter={(value: number) => `${value}%`}
                  />
                  <ReferenceLine y={0} yAxisId="left" stroke="var(--border)" />
                  <Tooltip
                    content={({ active, label }) => {
                      if (!active) return null;
                      const monthData = history.find((item) => item.name === String(label));
                      if (!monthData) return null;
                      return (
                        <div className="min-w-52 rounded-xl border border-border bg-card p-3 text-xs shadow-xl">
                          <p className="mb-2 font-semibold text-foreground">
                            {monthData.fullMonth}
                          </p>
                          <div className="space-y-1.5">
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Financial records</span>
                              <strong>{monthData.Records}</strong>
                            </p>
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Invoice amount</span>
                              <strong>{formatMoney(monthData["Invoice amount"], currency)}</strong>
                            </p>
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Cost before VAT</span>
                              <strong>{formatMoney(monthData["Cost before VAT"], currency)}</strong>
                            </p>
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Profit / loss</span>
                              <strong>{formatMoney(monthData["Profit / loss"], currency)}</strong>
                            </p>
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Output VAT</span>
                              <strong>
                                {monthData["Output VAT"] === null
                                  ? "Incomplete"
                                  : formatMoney(monthData["Output VAT"], currency)}
                              </strong>
                            </p>
                            <p className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Margin</span>
                              <strong>{monthData["Margin %"].toFixed(2)}%</strong>
                            </p>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="circle"
                    wrapperStyle={{ paddingBottom: 14, fontSize: 12 }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Invoice amount"
                    fill="var(--chart-1)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Cost before VAT"
                    fill="var(--primary)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Profit / loss"
                    fill="var(--success)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={22}
                  >
                    {history.map((item) => (
                      <Cell
                        key={item.fullMonth}
                        fill={item["Profit / loss"] < 0 ? "var(--destructive)" : "var(--success)"}
                      />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="right"
                    dataKey="Margin %"
                    type="monotone"
                    stroke="var(--chart-4)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "var(--card)", stroke: "var(--chart-4)", strokeWidth: 2 }}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Cost & Profit Mix">
          <p className="mb-3 text-xs text-muted-foreground">
            The split compares recorded cost with profit or loss for {period.toLowerCase()}.
          </p>
          {summary.invoiceAmount === 0 ? (
            <EmptyState>No invoices in this period.</EmptyState>
          ) : (
            <div className="relative h-[390px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={split}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="82%"
                    paddingAngle={4}
                    cornerRadius={5}
                    stroke="var(--card)"
                    strokeWidth={4}
                  >
                    {split.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `${formatMoney(value, currency)} (${mixTotal ? ((value / mixTotal) * 100).toFixed(1) : "0.0"}%)`,
                      name,
                    ]}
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
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    wrapperStyle={{ fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 top-[37%] text-center">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Invoice amount
                </p>
                <p className="mt-1 font-display text-lg font-semibold text-navy">
                  {formatMoney(summary.invoiceAmount, currency)}
                </p>
                <p
                  className={
                    summary.margin < 0
                      ? "mt-1 text-xs font-semibold text-destructive"
                      : "mt-1 text-xs font-semibold text-success"
                  }
                >
                  {summary.margin.toFixed(1)}% margin
                </p>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title={`Invoices · ${period}`}>
        {rows.length === 0 ? (
          <EmptyState>No invoices in this period.</EmptyState>
        ) : (
          <div className="app-table-scroll overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-navy text-left text-navy-foreground">
                <tr>
                  {["Invoice No.", "Date", "Customer"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold">
                      {h}
                    </th>
                  ))}
                  {[
                    "Source",
                    "Invoice amount",
                    "Cost before VAT",
                    "Output VAT",
                    "Profit / loss",
                  ].map(
                    (h) => (
                      <th
                        key={h}
                        className={`px-3 py-2.5 font-semibold ${h === "Source" ? "" : "text-right"}`}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const profit = financialProfit(r);
                  return (
                    <tr key={r.id} className="border-b border-border">
                      <td className="px-3 py-2.5 font-semibold text-navy">{r.invoiceNo}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatLongDate(r.date)}</td>
                      <td className="max-w-56 truncate px-3 py-2.5">{r.customer}</td>
                      <td className="px-3 py-2.5">
                        {r.source === "tax_invoice" ? "Tax Invoice" : "Manual P&L"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(r.invoiceAmount, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(r.costBeforeVat, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {r.vatAmount === null
                          ? "Not recorded"
                          : formatMoney(invoiceVat(r), currency)}
                      </td>
                      <td
                        className={
                          profit < 0
                            ? "px-3 py-2.5 text-right font-semibold text-destructive"
                            : "px-3 py-2.5 text-right font-semibold text-success"
                        }
                      >
                        {formatMoney(profit, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <ProfitLossRecords />
    </div>
  );
}
