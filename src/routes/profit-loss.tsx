import { createFileRoute } from "@tanstack/react-router";
import {
  BadgePercent,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Coins,
  Download,
  Receipt,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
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
import { EmptyState, Field, PageTitle, SectionCard } from "@/components/common/ui";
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
  validateSearch: (search: Record<string, unknown>): { section?: "invoices" } => {
    return search["section"] === "invoices" ? { section: "invoices" } : {};
  },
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

function periodYearFromMonth(key: string) {
  return Number(key.slice(0, 4));
}

function PnlMetricCard({
  label,
  value,
  caption,
  icon: Icon,
  accent,
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  accent: "amber" | "blue" | "violet" | "orange" | "teal" | "green" | "red";
  tone?: "good" | "bad";
}) {
  const palettes = {
    amber: {
      border: "border-amber-500/40",
      surface: "from-amber-500/[0.17] via-amber-500/[0.07] to-card",
      icon: "bg-amber-500 text-white shadow-sm shadow-amber-900/20 dark:bg-amber-400 dark:text-amber-950",
      stripe: "from-amber-600 via-amber-400/80",
      glow: "bg-amber-400/20",
      value: "text-amber-950 dark:text-amber-100",
    },
    blue: {
      border: "border-sky-500/40",
      surface: "from-sky-500/[0.17] via-sky-500/[0.07] to-card",
      icon: "bg-sky-600 text-white shadow-sm shadow-sky-900/20 dark:bg-sky-400 dark:text-sky-950",
      stripe: "from-sky-600 via-sky-400/80",
      glow: "bg-sky-400/20",
      value: "text-sky-950 dark:text-sky-100",
    },
    violet: {
      border: "border-violet-500/40",
      surface: "from-violet-500/[0.16] via-violet-500/[0.07] to-card",
      icon: "bg-violet-600 text-white shadow-sm shadow-violet-900/20 dark:bg-violet-400 dark:text-violet-950",
      stripe: "from-violet-600 via-violet-400/80",
      glow: "bg-violet-400/20",
      value: "text-violet-950 dark:text-violet-100",
    },
    orange: {
      border: "border-orange-500/40",
      surface: "from-orange-500/[0.16] via-orange-500/[0.07] to-card",
      icon: "bg-orange-500 text-white shadow-sm shadow-orange-900/20 dark:bg-orange-400 dark:text-orange-950",
      stripe: "from-orange-600 via-orange-400/80",
      glow: "bg-orange-400/20",
      value: "text-orange-950 dark:text-orange-100",
    },
    teal: {
      border: "border-teal-500/40",
      surface: "from-teal-500/[0.16] via-teal-500/[0.07] to-card",
      icon: "bg-teal-600 text-white shadow-sm shadow-teal-900/20 dark:bg-teal-400 dark:text-teal-950",
      stripe: "from-teal-600 via-teal-400/80",
      glow: "bg-teal-400/20",
      value: "text-teal-800 dark:text-teal-200",
    },
    green: {
      border: "border-emerald-500/40",
      surface: "from-emerald-500/[0.17] via-emerald-500/[0.07] to-card",
      icon: "bg-emerald-600 text-white shadow-sm shadow-emerald-900/20 dark:bg-emerald-400 dark:text-emerald-950",
      stripe: "from-emerald-600 via-emerald-400/80",
      glow: "bg-emerald-400/20",
      value: "text-emerald-800 dark:text-emerald-200",
    },
    red: {
      border: "border-rose-500/40",
      surface: "from-rose-500/[0.17] via-rose-500/[0.07] to-card",
      icon: "bg-rose-600 text-white shadow-sm shadow-rose-900/20 dark:bg-rose-400 dark:text-rose-950",
      stripe: "from-rose-600 via-rose-400/80",
      glow: "bg-rose-400/20",
      value: "text-rose-800 dark:text-rose-200",
    },
  } as const;
  const palette = palettes[accent];
  const valueTone =
    tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : palette.value;

  return (
    <article
      className={`group relative min-h-[148px] overflow-hidden rounded-2xl border ${palette.border} bg-gradient-to-br ${palette.surface} p-5 shadow-md shadow-slate-950/5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg`}
    >
      <div
        className={`pointer-events-none absolute -right-8 -top-10 size-28 rounded-full ${palette.glow} blur-2xl transition group-hover:scale-125`}
      />
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.stripe} to-transparent`}
      />
      <div className="relative flex h-full flex-col justify-between gap-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            {label}
          </p>
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${palette.icon}`}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        </div>
        <div>
          <p
            className={`break-words font-display text-[25px] font-semibold leading-tight sm:text-[27px] ${valueTone}`}
          >
            {value}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{caption}</p>
        </div>
      </div>
    </article>
  );
}

function ProfitLossPage() {
  const { section } = Route.useSearch();
  const financials = useFinancials();
  const settings = useSettings();
  const [month, setMonth] = useState(() => monthKey(todayIso()));
  const [year, setYear] = useState(() => periodYearFromMonth(monthKey(todayIso())));
  const [periodMode, setPeriodMode] = useState<"month" | "year" | "custom" | "all">("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  useEffect(() => {
    if (section !== "invoices") return;

    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById("profit-loss-invoices")
        ?.scrollIntoView({ block: "start", behavior: "smooth" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [section]);

  const currency = settings.data?.currency ?? "AED";
  const all = financials.data ?? [];
  const rows = (
    periodMode === "all"
      ? all
      : periodMode === "year"
        ? all.filter((r) => r.date.slice(0, 4) === String(year))
        : periodMode === "custom"
          ? all.filter(
              (r) =>
                (!customFrom || r.date >= customFrom) && (!customTo || r.date <= customTo),
            )
          : all.filter((r) => monthKey(r.date) === month)
  ).sort((a, b) => b.date.localeCompare(a.date));
  const summary = pnlSummary(rows);
  const period =
    periodMode === "all"
      ? "All time"
      : periodMode === "year"
        ? `Year ${year}`
        : periodMode === "custom"
          ? `${customFrom || "Start"} — ${customTo || "End"}`
          : formatMonth(month);
  const historySource =
    periodMode === "year" ? all.filter((r) => r.date.slice(0, 4) === String(year)) : all;
  const history = pnlByMonth(historySource).map((m) => ({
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
        `profit-loss-${
          periodMode === "all"
            ? "all-time"
            : periodMode === "year"
              ? year
              : periodMode === "custom"
                ? "custom"
                : month
        }.xlsx`,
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
          <Field label="Reporting period" htmlFor="pnl-period">
            <select
              id="pnl-period"
              className="h-9 rounded-md border border-input bg-card px-3 text-sm"
              value={periodMode}
              onChange={(event) =>
                setPeriodMode(event.target.value as "month" | "year" | "custom" | "all")
              }
            >
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
              <option value="custom">Custom date range</option>
              <option value="all">All time</option>
            </select>
          </Field>
          {periodMode === "month" && (
            <>
              <Field label="Month" htmlFor="pnl-month">
                <Input
                  id="pnl-month"
                  type="month"
                  className="w-44 bg-card"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) setMonth(e.target.value);
                  }}
                />
              </Field>
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous month"
                onClick={() => setMonth(shiftMonth(month, -1))}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next month"
                onClick={() => setMonth(shiftMonth(month, 1))}
              >
                <ChevronRight />
              </Button>
            </>
          )}
          {periodMode === "year" && (
            <Field label="Year" htmlFor="pnl-year">
              <Input
                id="pnl-year"
                type="number"
                min="1900"
                max="2100"
                className="w-28 bg-card"
                value={year}
                onChange={(event) => {
                  const nextYear = Number(event.target.value);
                  if (Number.isInteger(nextYear) && nextYear >= 1900 && nextYear <= 2100) {
                    setYear(nextYear);
                  }
                }}
              />
            </Field>
          )}
          {periodMode === "custom" && (
            <>
              <Field label="From" htmlFor="pnl-from">
                <Input
                  id="pnl-from"
                  type="date"
                  className="w-44 bg-card"
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                />
              </Field>
              <Field label="To" htmlFor="pnl-to">
                <Input
                  id="pnl-to"
                  type="date"
                  className="w-44 bg-card"
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                />
              </Field>
            </>
          )}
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <PnlMetricCard
          label="Total invoice amount"
          value={formatMoney(summary.invoiceAmount, currency)}
          caption="Combined revenue for the selected period"
          icon={Receipt}
          accent="amber"
        />
        <PnlMetricCard
          label="Cost before VAT"
          value={formatMoney(summary.costBeforeVat, currency)}
          caption="Recorded costs, excluding input VAT"
          icon={Wallet}
          accent="blue"
        />
        <PnlMetricCard
          label="Output VAT"
          value={
            summary.vat === null
              ? "Not recorded for all entries"
              : formatMoney(summary.vat, currency)
          }
          caption={
            summary.vat === null
              ? "VAT details are incomplete for this period"
              : "VAT collected across recorded entries"
          }
          icon={summary.vat === null ? CircleAlert : BadgePercent}
          accent={summary.vat === null ? "orange" : "violet"}
        />
        <PnlMetricCard
          label="Total cost including VAT"
          value={
            summary.costInclVat === null
              ? "Not recorded"
              : formatMoney(summary.costInclVat, currency)
          }
          caption={
            summary.costInclVat === null
              ? "Input VAT is not available for every entry"
              : "Includes input VAT where recorded"
          }
          icon={Coins}
          accent="orange"
        />
        <PnlMetricCard
          label="Total profit / loss"
          value={formatMoney(summary.profit, currency)}
          caption="Net result after recorded costs"
          icon={TrendingUp}
          accent={summary.profit < 0 ? "red" : "green"}
          tone={summary.profit < 0 ? "bad" : "good"}
        />
        <PnlMetricCard
          label="Overall profit margin"
          value={`${summary.margin.toFixed(2)}%`}
          caption="Profit as a share of invoice amount"
          icon={BadgePercent}
          accent={summary.margin < 0 ? "red" : "teal"}
          tone={summary.margin < 0 ? "bad" : "good"}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        This ledger combines finalized Tax Invoices with standalone Profit &amp; Loss entries. Cost
        before VAT excludes input VAT. Total profit includes input VAT only when recorded, and
        overall profit margin is total profit divided by invoice amount.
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

      <div id="profit-loss-invoices" className="scroll-mt-24">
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
                  ].map((h) => (
                    <th
                      key={h}
                      className={`px-3 py-2.5 font-semibold ${h === "Source" ? "" : "text-right"}`}
                    >
                      {h}
                    </th>
                  ))}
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
      </div>

      <ProfitLossRecords />
    </div>
  );
}
