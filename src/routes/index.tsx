import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  Calculator,
  CalendarDays,
  FileText,
  Gauge,
  LayoutGrid,
  Receipt,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { EmptyState, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { useActivity, useAllDocuments, useFinancials, useSettings } from "@/hooks/use-data";
import {
  formatLongDate,
  formatMoney,
  formatMonth,
  monthKey,
  pnlSummary,
  todayIso,
} from "@/services/calc";
import { DOC_LABELS, DOC_ROUTES } from "@/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Document Studio" },
      {
        name: "description",
        content:
          "Document counts, recent quotations, delivery notes and tax invoices, and this month's profit at a glance.",
      },
      { property: "og:title", content: "Dashboard — Document Studio" },
      {
        property: "og:description",
        content: "Document counts, recent documents and this month's profit at a glance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function DashboardMetricCard({
  label,
  value,
  caption,
  icon: Icon,
  accent = "orange",
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  accent?: "orange" | "blue" | "teal" | "violet" | "green" | "red";
  tone?: "good" | "bad";
}) {
  const palettes = {
    orange: {
      border: "border-amber-500/30",
      surface: "from-amber-500/[0.13] via-amber-500/[0.04] to-card",
      glow: "bg-amber-400/15 group-hover:bg-amber-400/25",
      icon: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      value: "text-navy",
      stripe: "from-amber-500 via-amber-300/70",
    },
    blue: {
      border: "border-sky-500/30",
      surface: "from-sky-500/[0.13] via-sky-500/[0.04] to-card",
      glow: "bg-sky-400/15 group-hover:bg-sky-400/25",
      icon: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
      value: "text-sky-800 dark:text-sky-200",
      stripe: "from-sky-500 via-sky-300/70",
    },
    teal: {
      border: "border-teal-500/30",
      surface: "from-teal-500/[0.13] via-teal-500/[0.04] to-card",
      glow: "bg-teal-400/15 group-hover:bg-teal-400/25",
      icon: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
      value: "text-teal-800 dark:text-teal-200",
      stripe: "from-teal-500 via-teal-300/70",
    },
    violet: {
      border: "border-violet-500/30",
      surface: "from-violet-500/[0.12] via-violet-500/[0.04] to-card",
      glow: "bg-violet-400/15 group-hover:bg-violet-400/25",
      icon: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
      value: "text-violet-800 dark:text-violet-200",
      stripe: "from-violet-500 via-violet-300/70",
    },
    green: {
      border: "border-emerald-500/30",
      surface: "from-emerald-500/[0.12] via-emerald-500/[0.04] to-card",
      glow: "bg-emerald-400/15 group-hover:bg-emerald-400/25",
      icon: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      value: "text-success",
      stripe: "from-emerald-500 via-emerald-300/70",
    },
    red: {
      border: "border-rose-500/30",
      surface: "from-rose-500/[0.12] via-rose-500/[0.04] to-card",
      glow: "bg-rose-400/15 group-hover:bg-rose-400/25",
      icon: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
      value: "text-destructive",
      stripe: "from-rose-500 via-rose-300/70",
    },
  } as const;
  const palette = palettes[accent];
  const valueTone =
    tone === "good" ? "text-success" : tone === "bad" ? "text-destructive" : palette.value;

  return (
    <article
      className={`group relative overflow-hidden rounded-2xl border ${palette.border} bg-gradient-to-br ${palette.surface} p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg`}
    >
      <div
        className={`pointer-events-none absolute -right-8 -top-10 size-28 rounded-full ${palette.glow} blur-2xl transition`}
      />
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.stripe} to-transparent`}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {label}
          </p>
          <p
            className={`mt-3 truncate font-display text-2xl font-semibold leading-tight ${valueTone} sm:text-[28px]`}
          >
            {value}
          </p>
        </div>
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${palette.icon}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      <p className="relative mt-3 text-xs text-muted-foreground">{caption}</p>
    </article>
  );
}

function DocumentAction({
  to,
  title,
  description,
  icon: Icon,
  tone,
}: {
  to: "/quotation" | "/delivery-note" | "/tax-invoice";
  title: string;
  description: string;
  icon: LucideIcon;
  tone: "orange" | "blue" | "green";
}) {
  const toneStyles = {
    orange: {
      card: "border-amber-500/25 from-amber-500/[0.13] to-card hover:border-amber-500/50",
      icon: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      arrow: "group-hover:text-amber-700 dark:group-hover:text-amber-300",
    },
    blue: {
      card: "border-sky-500/25 from-sky-500/[0.13] to-card hover:border-sky-500/50",
      icon: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
      arrow: "group-hover:text-sky-700 dark:group-hover:text-sky-300",
    },
    green: {
      card: "border-emerald-500/25 from-emerald-500/[0.13] to-card hover:border-emerald-500/50",
      icon: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      arrow: "group-hover:text-emerald-700 dark:group-hover:text-emerald-300",
    },
  }[tone];

  return (
    <Link
      to={to}
      className={`group flex min-h-[92px] items-center gap-3 rounded-xl border bg-gradient-to-br ${toneStyles.card} p-3.5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${toneStyles.icon}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-foreground">{title}</span>
        <span className="mt-1 block text-xs leading-4 text-muted-foreground">{description}</span>
      </span>
      <ArrowUpRight
        className={`size-4 shrink-0 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${toneStyles.arrow}`}
      />
    </Link>
  );
}

function Dashboard() {
  const documents = useAllDocuments();
  const financials = useFinancials();
  const activity = useActivity();
  const settings = useSettings();
  const all = documents.data ?? [];
  const currency = settings.data?.currency ?? "AED";
  const month = monthKey(todayIso());
  const summary = pnlSummary((financials.data ?? []).filter((row) => monthKey(row.date) === month));
  const count = (type: string) =>
    documents.data ? String(all.filter((d) => d.type === type).length) : "—";

  return (
    <div className="dashboard-page space-y-7">
      <PageTitle
        icon={LayoutGrid}
        actions={
          <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
            <CalendarDays className="size-3.5 text-primary" aria-hidden="true" />
            {formatLongDate(todayIso())}
          </div>
        }
      >
        Dashboard
      </PageTitle>

      <p className="text-sm text-muted-foreground">Your workspace at a glance</p>

      {documents.isError && (
        <p role="alert" className="text-sm text-destructive">
          {documents.error.message}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <DashboardMetricCard
          label="Total quotations"
          value={count("quotation")}
          caption="Saved quotations"
          icon={FileText}
          accent="orange"
        />
        <DashboardMetricCard
          label="Total delivery notes"
          value={count("delivery_note")}
          caption="Saved delivery notes"
          icon={Truck}
          accent="blue"
        />
        <DashboardMetricCard
          label="Total tax invoices"
          value={count("tax_invoice")}
          caption="Saved tax invoices"
          icon={Receipt}
          accent="teal"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
        <SectionCard
          title="Create a document"
          className="overflow-hidden rounded-2xl border-border/70 shadow-card"
        >
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
            <DocumentAction
              to="/quotation"
              title="New quotation"
              description="Prepare a customer proposal"
              icon={FileText}
              tone="orange"
            />
            <DocumentAction
              to="/delivery-note"
              title="New delivery note"
              description="Record an outgoing delivery"
              icon={Truck}
              tone="blue"
            />
            <DocumentAction
              to="/tax-invoice"
              title="New tax invoice"
              description="Create a customer invoice"
              icon={Receipt}
              tone="green"
            />
          </div>
        </SectionCard>

        <SectionCard
          title={`Financial summary · ${formatMonth(month)}`}
          className="overflow-hidden rounded-2xl border-border/70 shadow-card"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/profit-loss">Open Profit &amp; Loss</Link>
            </Button>
          }
        >
          {financials.isError && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {financials.error.message}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <DashboardMetricCard
              label="Invoice amount"
              value={formatMoney(summary.invoiceAmount, currency)}
              caption="P&L records + finalized Tax Invoices this month"
              icon={Receipt}
              accent="orange"
            />
            <DashboardMetricCard
              label="Financial records"
              value={financials.isLoading ? "—" : String(summary.count)}
              caption="P&L records + finalized Tax Invoices this month"
              icon={FileText}
              accent="violet"
            />
            <DashboardMetricCard
              label="Cost including VAT"
              value={
                summary.costInclVat === null
                  ? "Not recorded"
                  : formatMoney(summary.costInclVat, currency)
              }
              caption="This month"
              icon={Calculator}
              accent="blue"
            />
            <DashboardMetricCard
              label="Profit / loss"
              value={formatMoney(summary.profit, currency)}
              caption="This month"
              icon={Activity}
              accent={summary.profit < 0 ? "red" : "green"}
              tone={summary.profit < 0 ? "bad" : "good"}
            />
            <DashboardMetricCard
              label="Profit margin"
              value={`${summary.margin.toFixed(2)}%`}
              caption="This month"
              icon={Gauge}
              accent={summary.margin < 0 ? "red" : "violet"}
              tone={summary.margin < 0 ? "bad" : "good"}
            />
          </div>
          <p className="mt-4 rounded-lg bg-muted/60 px-3.5 py-3 text-xs leading-5 text-muted-foreground">
            This summary combines internal Profit &amp; Loss entries with finalized Tax Invoices.
            VAT is shown only when recorded; input VAT may be unavailable.
          </p>
        </SectionCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <SectionCard
          title="Recent documents"
          className="overflow-hidden rounded-2xl border-border/70 shadow-card"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/history">View all</Link>
            </Button>
          }
        >
          {all.length === 0 ? (
            <EmptyState>
              No documents saved yet. Create one above and it will appear here.
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {all.slice(0, 6).map((d) => (
                <li key={d.id}>
                  <Link
                    to={DOC_ROUTES[d.type]}
                    search={{ id: d.id }}
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-transparent p-3 transition hover:border-border/70 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      className={`grid size-10 place-items-center rounded-xl ${
                        d.type === "quotation"
                          ? "bg-primary/10 text-primary"
                          : d.type === "delivery_note"
                            ? "bg-sky-500/10 text-sky-600 dark:text-sky-300"
                            : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                      }`}
                    >
                      {d.type === "quotation" ? (
                        <FileText className="size-4" aria-hidden="true" />
                      ) : d.type === "delivery_note" ? (
                        <Truck className="size-4" aria-hidden="true" />
                      ) : (
                        <Receipt className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-navy">
                        {d.number}
                      </span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {d.customer.name || "No customer"}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-xs font-medium text-muted-foreground">
                        {formatLongDate(d.date)}
                      </span>
                      <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-primary">
                        {DOC_LABELS[d.type]}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent activity"
          className="overflow-hidden rounded-2xl border-border/70 shadow-card"
        >
          {(activity.data ?? []).length === 0 ? (
            <EmptyState>Saving or deleting a document is recorded here.</EmptyState>
          ) : (
            <ul className="space-y-4">
              {(activity.data ?? []).slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="flex gap-3 border-b border-border/70 pb-4 last:border-0 last:pb-0"
                >
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                    <Activity className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium leading-5">{entry.message}</span>
                    <span className="mt-1.5 block text-xs text-muted-foreground">
                      {new Date(entry.at).toLocaleString("en-GB", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
