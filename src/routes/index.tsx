import { createFileRoute, Link } from "@tanstack/react-router";
import { FileText, LayoutGrid, Plus, Receipt, Truck } from "lucide-react";
import { EmptyState, PageTitle, SectionCard, StatCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { useActivity, useAllDocuments, useFinancials, useSettings } from "@/hooks/use-data";
import { formatLongDate, formatMoney, formatMonth, monthKey, pnlSummary, todayIso } from "@/services/calc";
import { DOC_LABELS, DOC_ROUTES } from "@/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Document Studio" },
      { name: "description", content: "Document counts, recent quotations, delivery notes and tax invoices, and this month's profit at a glance." },
      { property: "og:title", content: "Dashboard — Document Studio" },
      { property: "og:description", content: "Document counts, recent documents and this month's profit at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const documents = useAllDocuments();
  const financials = useFinancials();
  const activity = useActivity();
  const settings = useSettings();
  const all = documents.data ?? [];
  const currency = settings.data?.currency ?? "AED";
  const month = monthKey(todayIso());
  const summary = pnlSummary((financials.data ?? []).filter((row) => monthKey(row.date) === month));
  const count = (type: string) => (documents.data ? String(all.filter((d) => d.type === type).length) : "—");

  return (
    <div className="space-y-6">
      <PageTitle icon={LayoutGrid}>Dashboard</PageTitle>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total quotations" value={count("quotation")} />
        <StatCard label="Total delivery notes" value={count("delivery_note")} />
        <StatCard label="Total tax invoices" value={count("tax_invoice")} />
      </div>

      <SectionCard title="Create a document">
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link to="/quotation"><Plus /> <FileText /> New Quotation</Link>
          </Button>
          <Button asChild>
            <Link to="/delivery-note"><Plus /> <Truck /> New Delivery Note</Link>
          </Button>
          <Button asChild>
            <Link to="/tax-invoice"><Plus /> <Receipt /> New Tax Invoice</Link>
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title={`Financial summary · ${formatMonth(month)}`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/profit-loss">Open Profit &amp; Loss</Link>
          </Button>
        }
      >
        {financials.isError && <p role="alert" className="mb-3 text-sm text-destructive">{financials.error.message}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Invoice amount" value={formatMoney(summary.invoiceAmount, currency)} />
          <StatCard label="Cost including VAT" value={summary.costInclVat === null ? "Not recorded" : formatMoney(summary.costInclVat, currency)} />
          <StatCard label="Profit / loss" value={formatMoney(summary.profit, currency)} tone={summary.profit < 0 ? "bad" : "good"} />
          <StatCard label="Profit margin" value={`${summary.margin.toFixed(2)}%`} tone={summary.margin < 0 ? "bad" : "good"} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">VAT shown in reports is output VAT. Input VAT on purchases is not recorded, so cost including VAT is unavailable.</p>
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <SectionCard
          title="Recent documents"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link to="/history">View all</Link>
            </Button>
          }
        >
          {all.length === 0 ? (
            <EmptyState>No documents saved yet. Create one above and it will appear here.</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {all.slice(0, 6).map((d) => (
                <li key={d.id}>
                  <Link
                    to={DOC_ROUTES[d.type]}
                    search={{ id: d.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 text-sm hover:bg-accent"
                  >
                    <span className="truncate font-semibold text-navy">{d.number}</span>
                    <span className="text-muted-foreground">{formatLongDate(d.date)}</span>
                    <span className="col-span-2 truncate text-muted-foreground">
                      {DOC_LABELS[d.type]} · {d.customer.name || "No customer"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Recent activity">
          {(activity.data ?? []).length === 0 ? (
            <EmptyState>Saving or deleting a document is recorded here.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {(activity.data ?? []).slice(0, 8).map((entry) => (
                <li key={entry.id} className="border-l-2 border-primary pl-3 text-sm">
                  <p className="font-medium">{entry.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(entry.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
