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
  invoiceVat,
  monthKey,
  pnlByMonth,
  pnlSummary,
  round2,
  todayIso,
} from "@/services/calc";
import { buildPnlWorkbook } from "@/services/excel/export-pnl";
import { downloadBlob } from "@/services/pdf/generate";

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
    Profit: Math.max(m.profit, 0),
    Loss: Math.abs(Math.min(m.profit, 0)),
    "Cost before VAT": m.costBeforeVat,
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
        <p className="text-sm text-muted-foreground">Loading finalized Supabase invoices…</p>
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
          {summary.count} financial invoice{summary.count === 1 ? "" : "s"} · {currency}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total invoice amount"
          value={formatMoney(summary.invoiceAmount, currency)}
        />
        <StatCard label="Cost before VAT" value={formatMoney(summary.costBeforeVat, currency)} />
        <StatCard label="Total VAT" value={formatMoney(summary.vat, currency)} />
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
        Total VAT is the invoice output VAT. Purchase input VAT is not recorded, so cost including
        VAT is unavailable; profit is revenue before VAT less cost before VAT.
      </p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <SectionCard title="Monthly Financial History">
          {history.length === 0 ? (
            <EmptyState>No invoices yet.</EmptyState>
          ) : (
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis
                    yAxisId="left"
                    fontSize={12}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <YAxis yAxisId="right" orientation="right" fontSize={12} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      color: "var(--foreground)",
                    }}
                    labelStyle={{ color: "var(--foreground)" }}
                  />
                  <Legend />
                  <Bar
                    yAxisId="left"
                    dataKey="Profit"
                    fill="var(--success)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Loss"
                    fill="var(--destructive)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="Cost before VAT"
                    fill="var(--primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line yAxisId="right" dataKey="Margin %" stroke="var(--navy)" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Profit & Cost Distribution">
          {summary.invoiceAmount === 0 ? (
            <EmptyState>No invoices in this period.</EmptyState>
          ) : (
            <div className="relative h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={split}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="62%"
                    outerRadius="85%"
                    paddingAngle={3}
                  >
                    {split.map((s) => (
                      <Cell key={s.name} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      color: "var(--foreground)",
                    }}
                    labelStyle={{ color: "var(--foreground)" }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Total invoice
                </p>
                <p className="font-display text-lg font-semibold text-navy">
                  {formatMoney(summary.invoiceAmount, currency)}
                </p>
                <p
                  className={
                    summary.margin < 0
                      ? "text-xs font-semibold text-destructive"
                      : "text-xs font-semibold text-success"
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-navy text-left text-navy-foreground">
                <tr>
                  {["Invoice No.", "Date", "Customer"].map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold">
                      {h}
                    </th>
                  ))}
                  {["Invoice subtotal", "Cost before VAT", "Output VAT", "Profit / loss"].map(
                    (h) => (
                      <th key={h} className="px-3 py-2.5 text-right font-semibold">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const profit = round2(r.invoiceAmount - r.costBeforeVat);
                  return (
                    <tr key={r.id} className="border-b border-border">
                      <td className="px-3 py-2.5 font-semibold text-navy">{r.invoiceNo}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatLongDate(r.date)}</td>
                      <td className="max-w-56 truncate px-3 py-2.5">{r.customer}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(r.invoiceAmount, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(r.costBeforeVat, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatMoney(invoiceVat(r), currency)}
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
    </div>
  );
}
