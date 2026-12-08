import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  Calculator,
  FileText,
  Gauge,
  LayoutGrid,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  Truck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyState, Field, SectionCard } from "@/components/common/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import {
  useActivity,
  useAllDocuments,
  useFinancials,
  useProfitLossRecords,
  useRemoveSupplier,
  useSaveSupplier,
  useSettings,
  useSuppliers,
} from "@/hooks/use-data";
import {
  formatLongDate,
  formatMoney,
  formatMonth,
  monthKey,
  pnlSummary,
  todayIso,
} from "@/services/calc";
import { summarizeProfitLossPaymentStatuses } from "@/services/profitLossRecords";
import { DOC_LABELS, DOC_ROUTES, type SupplierRecord } from "@/types";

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
  to,
  accent = "orange",
}: {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  to: "/quotation" | "/delivery-note" | "/tax-invoice";
  accent?: "orange" | "blue" | "teal" | "violet" | "green" | "red";
}) {
  const palettes = {
    orange: {
      surface: "from-orange-500 via-amber-500 to-orange-500",
      glow: "bg-amber-200/20 group-hover:bg-amber-100/30",
    },
    blue: {
      surface: "from-sky-400 via-blue-500 to-blue-600",
      glow: "bg-sky-100/20 group-hover:bg-sky-50/30",
    },
    teal: {
      surface: "from-emerald-400 via-teal-500 to-cyan-500",
      glow: "bg-teal-100/20 group-hover:bg-teal-50/30",
    },
    violet: {
      surface: "from-violet-500 via-purple-500 to-fuchsia-500",
      glow: "bg-violet-100/20 group-hover:bg-violet-50/30",
    },
    green: {
      surface: "from-emerald-400 via-green-500 to-lime-500",
      glow: "bg-emerald-100/20 group-hover:bg-emerald-50/30",
    },
    red: {
      surface: "from-rose-500 via-red-500 to-orange-500",
      glow: "bg-rose-100/20 group-hover:bg-rose-50/30",
    },
  } as const;
  const palette = palettes[accent];

  return (
    <Link
      to={to}
      aria-label={`${label}: ${value}. View details`}
      className={`group relative block min-h-[148px] overflow-hidden rounded-xl border border-white/25 bg-gradient-to-br ${palette.surface} text-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`}
    >
      <div className="pointer-events-none absolute -right-10 -top-8 size-36 rounded-full border border-white/10 bg-white/[0.06] transition-transform duration-300 group-hover:scale-110" />
      <div
        className={`pointer-events-none absolute -bottom-16 right-5 size-40 rounded-full ${palette.glow} transition`}
      />
      <div className="relative flex h-9 items-center justify-between border-b border-white/20 bg-white/[0.08] px-3.5">
        <span className="grid size-6 place-items-center rounded-md bg-white/15">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-white/90">
          View details
          <ArrowUpRight
            className="size-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
      <div className="relative flex min-h-[108px] flex-col justify-end px-4 pb-3.5 pt-3">
        <p className="text-[10px] font-medium text-white/75">{caption}</p>
        <p className="mt-0.5 truncate text-sm font-semibold leading-tight text-white">{label}</p>
        <p className="mt-1 truncate font-display text-2xl font-semibold leading-none text-white sm:text-3xl">
          {value}
        </p>
      </div>
    </Link>
  );
}

function FinancialMetric({
  label,
  value,
  icon: Icon,
  tone = "navy",
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone?: "navy" | "green" | "red" | "violet";
}) {
  const tones = {
    navy: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
    green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    red: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
    violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  };

  return (
    <div className="min-w-0 rounded-xl border border-border/70 bg-background/70 p-4 transition hover:border-border hover:bg-accent/30">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 break-words font-display text-lg font-semibold leading-tight text-navy sm:text-xl">
        {value}
      </p>
    </div>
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
  tone: "blue" | "orange" | "green";
}) {
  const toneStyles = {
    blue: {
      card: "from-blue-700 via-blue-800 to-indigo-950 hover:border-blue-300/50",
      border: "border-blue-300/25",
      glow: "bg-sky-300/15 group-hover:bg-sky-300/25",
    },
    orange: {
      card: "from-amber-500 via-orange-600 to-orange-700 hover:border-amber-200/60",
      border: "border-amber-200/35",
      glow: "bg-amber-200/20 group-hover:bg-amber-200/30",
    },
    green: {
      card: "from-emerald-600 via-green-700 to-emerald-800 hover:border-emerald-200/55",
      border: "border-emerald-200/30",
      glow: "bg-emerald-200/15 group-hover:bg-emerald-200/25",
    },
  }[tone];

  return (
    <Link
      to={to}
      className={`group relative flex min-h-[72px] items-center gap-2 overflow-hidden rounded-2xl border ${toneStyles.border} bg-gradient-to-br ${toneStyles.card} p-2.5 text-white shadow-lg shadow-slate-950/10 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      <span
        className={`pointer-events-none absolute -right-8 -top-10 size-28 rounded-full ${toneStyles.glow} blur-2xl transition`}
      />
      <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/50 via-white/20 to-transparent" />
      <span className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/15 shadow-inner backdrop-blur-sm">
        <Icon className="size-4 text-white" aria-hidden="true" />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-xs font-semibold leading-4 text-white">{title}</span>
        <span className="mt-0.5 block text-[10px] leading-3.5 text-sky-100/85">{description}</span>
      </span>
      <span className="relative grid size-7 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white transition group-hover:bg-white/20">
        <ArrowUpRight className="size-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

type SupplierForm = Omit<SupplierRecord, "id" | "createdAt" | "updatedAt">;

const EMPTY_SUPPLIER_FORM: SupplierForm = {
  name: "",
  contactName: "",
  phone: "",
  email: "",
  address: "",
};

function SuppliersFinderDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const suppliers = useSuppliers();
  const saveSupplier = useSaveSupplier();
  const removeSupplier = useRemoveSupplier();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<SupplierForm>(EMPTY_SUPPLIER_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [supplierToRemove, setSupplierToRemove] = useState<SupplierRecord | null>(null);

  const matches = (suppliers.data ?? [])
    .filter((supplier) =>
      [supplier.name, supplier.contactName, supplier.phone, supplier.email, supplier.address]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const resetForm = () => {
    setForm(EMPTY_SUPPLIER_FORM);
    setEditingId(null);
  };

  const submitSupplier = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const now = new Date().toISOString();
    const existing = suppliers.data?.find((supplier) => supplier.id === editingId);
    saveSupplier.mutate(
      {
        ...form,
        name: form.name.trim(),
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        id: editingId ?? crypto.randomUUID(),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      },
      {
        onSuccess: () => {
          toast.success(editingId ? "Supplier updated." : "Supplier added.");
          resetForm();
        },
        onError: (error) =>
          toast.error(error instanceof Error ? error.message : "Could not save supplier."),
      },
    );
  };

  const editSupplier = (supplier: SupplierRecord) => {
    setForm({
      name: supplier.name,
      contactName: supplier.contactName,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
    });
    setEditingId(supplier.id);
  };

  const confirmRemove = () => {
    if (!supplierToRemove) return;
    removeSupplier.mutate(supplierToRemove.id, {
      onSuccess: () => {
        toast.success("Supplier removed.");
        setSupplierToRemove(null);
      },
      onError: (error) =>
        toast.error(error instanceof Error ? error.message : "Could not remove supplier."),
    });
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen);
          if (!nextOpen) {
            setQuery("");
            resetForm();
          }
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display uppercase text-navy">Suppliers Finder</DialogTitle>
            <DialogDescription>
              Search and manage suppliers in your local directory.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitSupplier} className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <p className="text-sm font-semibold text-navy">
              {editingId ? "Edit supplier" : "Add a supplier"}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Supplier name" htmlFor="supplier-name">
                <Input
                  id="supplier-name"
                  autoComplete="organization"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </Field>
              <Field label="Contact person" htmlFor="supplier-contact">
                <Input
                  id="supplier-contact"
                  autoComplete="name"
                  maxLength={120}
                  value={form.contactName}
                  onChange={(event) => setForm({ ...form, contactName: event.target.value })}
                />
              </Field>
              <Field label="Phone" htmlFor="supplier-phone">
                <Input
                  id="supplier-phone"
                  autoComplete="tel"
                  type="tel"
                  maxLength={40}
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </Field>
              <Field label="Email" htmlFor="supplier-email">
                <Input
                  id="supplier-email"
                  autoComplete="email"
                  type="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                />
              </Field>
              <Field label="Address" htmlFor="supplier-address" className="sm:col-span-2">
                <Input
                  id="supplier-address"
                  autoComplete="street-address"
                  maxLength={240}
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                />
              </Field>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel edit
                </Button>
              )}
              <Button type="submit" disabled={saveSupplier.isPending}>
                <Plus aria-hidden="true" />
                {editingId ? "Save changes" : "Add supplier"}
              </Button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search suppliers"
                placeholder="Search name, contact, phone, email or address"
                className="pl-9"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            {suppliers.isPending ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Loading suppliers…</p>
            ) : suppliers.isError ? (
              <div className="space-y-3 py-2">
                <p role="alert" className="text-sm text-destructive">
                  {suppliers.error.message}
                </p>
                <Button type="button" variant="outline" onClick={() => void suppliers.refetch()}>
                  Try again
                </Button>
              </div>
            ) : matches.length === 0 ? (
              <EmptyState>
                {query.trim()
                  ? "No suppliers match your search."
                  : "No suppliers yet. Add one above to start your directory."}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border rounded-xl border px-4">
                {matches.map((supplier) => (
                  <li
                    key={supplier.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold text-navy">{supplier.name}</p>
                      {supplier.contactName && (
                        <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                          <UserRound className="size-3 shrink-0" aria-hidden="true" />
                          {supplier.contactName}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {supplier.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="size-3" aria-hidden="true" />
                            {supplier.phone}
                          </span>
                        )}
                        {supplier.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="size-3" aria-hidden="true" />
                            {supplier.email}
                          </span>
                        )}
                        {supplier.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" aria-hidden="true" />
                            {supplier.address}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Edit ${supplier.name}`}
                        onClick={() => editSupplier(supplier)}
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${supplier.name}`}
                        onClick={() => setSupplierToRemove(supplier)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(supplierToRemove)}
        onOpenChange={(nextOpen) => !nextOpen && setSupplierToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove supplier?</AlertDialogTitle>
            <AlertDialogDescription>
              {supplierToRemove?.name} will be removed from your local directory.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeSupplier.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={removeSupplier.isPending} onClick={confirmRemove}>
              Remove supplier
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Dashboard() {
  const documents = useAllDocuments();
  const profitLossRecords = useProfitLossRecords();
  const financials = useFinancials();
  const activity = useActivity();
  const settings = useSettings();
  const [finderOpen, setFinderOpen] = useState(false);
  const all = documents.data ?? [];
  const currency = settings.data?.currency ?? "AED";
  const month = monthKey(todayIso());
  const summary = pnlSummary((financials.data ?? []).filter((row) => monthKey(row.date) === month));
  const paymentSummary = summarizeProfitLossPaymentStatuses(profitLossRecords.data ?? []);
  const paymentChart = [
    {
      key: "paid",
      label: "Paid",
      detail: "Invoices settled",
      value: paymentSummary.paid,
      color: "#16a34a",
      surface:
        "border-emerald-200/70 bg-gradient-to-r from-emerald-50/90 to-card dark:border-emerald-400/20 dark:from-emerald-400/[0.06]",
      iconSurface: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300",
    },
    {
      key: "processing",
      label: "Processing",
      detail: "Unpaid · under 30 days",
      value: paymentSummary.processing,
      color: "#eab308",
      surface:
        "border-amber-200/70 bg-gradient-to-r from-amber-50/90 to-card dark:border-amber-400/20 dark:from-amber-400/[0.06]",
      iconSurface: "bg-amber-100 text-amber-700 dark:bg-amber-400/10 dark:text-amber-300",
    },
    {
      key: "overdue",
      label: "Overdue unpaid",
      detail: "30+ days outstanding",
      value: paymentSummary.overdue,
      color: "#dc2626",
      surface:
        "border-rose-200/70 bg-gradient-to-r from-rose-50/90 to-card dark:border-rose-400/20 dark:from-rose-400/[0.06]",
      iconSurface: "bg-rose-100 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300",
    },
  ];
  const count = (type: string) =>
    documents.data ? String(all.filter((d) => d.type === type).length) : "—";

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1600px] space-y-6">
      {(documents.isError || profitLossRecords.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {documents.error?.message ?? profitLossRecords.error?.message}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <DashboardMetricCard
          label="Total quotations"
          value={count("quotation")}
          caption="Saved quotations"
          icon={FileText}
          to="/quotation"
          accent="orange"
        />
        <DashboardMetricCard
          label="Total delivery notes"
          value={count("delivery_note")}
          caption="Saved delivery notes"
          icon={Truck}
          to="/delivery-note"
          accent="blue"
        />
        <DashboardMetricCard
          label="Total tax invoices"
          value={profitLossRecords.data === undefined ? "—" : String(profitLossRecords.data.length)}
          caption="Saved P&L invoice records"
          icon={Receipt}
          to="/tax-invoice"
          accent="teal"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(260px,0.82fr)_minmax(0,1.6fr)]">
        <SectionCard
          title="Create a document"
          className="overflow-hidden rounded-2xl border-border/70 shadow-card"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <DocumentAction
              to="/quotation"
              title="New quotation"
              description="Prepare a customer proposal"
              icon={FileText}
              tone="blue"
            />
            <DocumentAction
              to="/delivery-note"
              title="New delivery note"
              description="Record an outgoing delivery"
              icon={Truck}
              tone="orange"
            />
            <DocumentAction
              to="/tax-invoice"
              title="New tax invoice"
              description="Create a customer invoice"
              icon={Receipt}
              tone="green"
            />
            <button
              type="button"
              onClick={() => setFinderOpen(true)}
              className="group relative flex min-h-[72px] items-center gap-2 overflow-hidden rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-blue-50 to-white p-2.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700 shadow-sm">
                <Search className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold leading-4 text-navy">
                  Suppliers Finder
                </span>
                <span className="mt-0.5 block text-[10px] leading-3.5 text-slate-600">
                  Search your local directory
                </span>
              </span>
              <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white">
                New
              </span>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sky-100 text-sky-700 transition group-hover:bg-sky-200">
                <ArrowUpRight className="size-3.5 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
            </button>
          </div>
          <div className="mt-4 flex min-h-14 items-center justify-center rounded-xl border border-sky-100 bg-gradient-to-r from-slate-50 via-white to-sky-50 px-4 py-2 text-center">
            <div>
              <p className="text-xs font-semibold text-navy">
                Your business documents, all in one place
              </p>
              <p className="mt-1 text-[10px] leading-3.5 text-muted-foreground">
                Create, organize, and keep your work moving.
              </p>
            </div>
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
          <div className="grid gap-3 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)]">
            <div className="relative flex min-h-40 flex-col justify-between overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.14] via-amber-500/[0.06] to-card p-5 shadow-sm">
              <span className="pointer-events-none absolute -right-7 -top-8 size-28 rounded-full bg-amber-400/15 blur-2xl" />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Invoice amount
                </p>
                <span className="grid size-10 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Receipt className="size-5" aria-hidden="true" />
                </span>
              </div>
              <div className="relative">
                <p className="break-words font-display text-2xl font-semibold leading-tight text-navy sm:text-[28px]">
                  {formatMoney(summary.invoiceAmount, currency)}
                </p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  P&amp;L records + finalized Tax Invoices this month
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FinancialMetric
                label="Financial records"
                value={financials.isLoading ? "—" : String(summary.count)}
                icon={FileText}
                tone="violet"
              />
              <FinancialMetric
                label="Cost including VAT"
                value={
                  summary.costInclVat === null
                    ? "Not recorded"
                    : formatMoney(summary.costInclVat, currency)
                }
                icon={Calculator}
              />
              <FinancialMetric
                label="Profit / loss"
                value={formatMoney(summary.profit, currency)}
                icon={Activity}
                tone={summary.profit < 0 ? "red" : "green"}
              />
              <FinancialMetric
                label="Profit margin"
                value={`${summary.margin.toFixed(2)}%`}
                icon={Gauge}
                tone={summary.margin < 0 ? "red" : "violet"}
              />
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Invoice payment status"
        className="relative overflow-hidden rounded-3xl border-border/70 shadow-xl shadow-slate-900/5"
        actions={
          <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
            <Link to="/profit-loss">
              View Profit &amp; Loss
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        }
      >
        <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-primary/[0.04] blur-3xl" />
        <div className="relative mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/15 bg-gradient-to-r from-primary/[0.1] via-primary/[0.04] to-card px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary shadow-sm">
              <Activity className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy">Receivables at a glance</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                Unpaid invoices stay yellow as Processing for the first 29 days, then turn red on
                day 30.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
            <span className="size-2 rounded-full bg-amber-500" />
            30-day aging rule
          </span>
        </div>
        {profitLossRecords.isPending ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading invoice payment statuses…
          </p>
        ) : profitLossRecords.isError ? (
          <p role="alert" className="py-8 text-center text-sm text-destructive">
            {profitLossRecords.error.message}
          </p>
        ) : paymentSummary.total === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No Profit &amp; Loss invoices to analyze yet.
          </p>
        ) : (
          <div className="grid items-center gap-4 sm:grid-cols-[minmax(220px,0.8fr)_minmax(260px,1.2fr)]">
            <div className="relative mx-auto h-64 w-full max-w-xs rounded-3xl border border-border/60 bg-gradient-to-br from-card via-card to-slate-50/80 p-2 shadow-inner dark:to-slate-900/30">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentChart}
                    dataKey="value"
                    nameKey="label"
                    innerRadius="68%"
                    outerRadius="92%"
                    paddingAngle={2}
                    stroke="none"
                  >
                    {paymentChart.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [`${value} invoice${value === 1 ? "" : "s"}`, name]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-3xl font-semibold text-navy">
                  {paymentSummary.total}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {paymentSummary.total === 1 ? "Invoice" : "Invoices"}
                </span>
              </div>
            </div>
            <div className="grid gap-3">
              {paymentChart.map((item) => {
                const share =
                  paymentSummary.total > 0
                    ? Math.round((item.value / paymentSummary.total) * 100)
                    : 0;

                return (
                  <div
                    key={item.key}
                    className={`rounded-2xl border p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${item.surface}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`grid size-10 shrink-0 place-items-center rounded-xl ${item.iconSurface}`}
                        >
                          <span
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: item.color }}
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-navy">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {item.detail}
                          </span>
                        </span>
                      </div>
                      <span className="font-display text-2xl font-semibold tabular-nums text-navy">
                        {item.value}
                      </span>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background/80">
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ backgroundColor: item.color, width: `${share}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-right text-[11px] font-medium text-muted-foreground">
                      {share}% of invoices
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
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
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border/60 bg-background/60 p-3 transition hover:border-primary/30 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4 sm:p-3.5"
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
            <ul className="relative space-y-0 before:absolute before:bottom-5 before:left-[15px] before:top-5 before:w-px before:bg-border">
              {(activity.data ?? []).slice(0, 8).map((entry) => (
                <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                  <span className="relative z-10 mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-border/70 bg-card text-primary shadow-sm">
                    <Activity className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 rounded-xl border border-border/60 bg-background/60 px-3.5 py-3">
                    <span className="block text-sm font-medium leading-5">{entry.message}</span>
                    <span className="mt-2 block text-xs text-muted-foreground">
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
      <SuppliersFinderDialog open={finderOpen} onOpenChange={setFinderOpen} />
    </div>
  );
}
