import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  Calculator,
  CalendarDays,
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
import {
  useActivity,
  useAllDocuments,
  useFinancials,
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
      className={`group relative min-h-[96px] overflow-hidden rounded-2xl border ${palette.border} bg-gradient-to-br ${palette.surface} p-3 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg`}
    >
      <div
        className={`pointer-events-none absolute -right-8 -top-10 size-28 rounded-full ${palette.glow} blur-2xl transition`}
      />
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.stripe} to-transparent`}
      />
      <div className="relative flex items-center gap-3">
        <span
          className={`grid size-10 shrink-0 place-items-center rounded-full shadow-sm ${palette.icon}`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {label}
          </p>
          <p
            className={`mt-1 truncate font-display text-xl font-semibold leading-tight ${valueTone} sm:text-2xl`}
          >
            {value}
          </p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">{caption}</p>
        </div>
      </div>
    </article>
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
  const financials = useFinancials();
  const activity = useActivity();
  const settings = useSettings();
  const [finderOpen, setFinderOpen] = useState(false);
  const all = documents.data ?? [];
  const currency = settings.data?.currency ?? "AED";
  const month = monthKey(todayIso());
  const summary = pnlSummary((financials.data ?? []).filter((row) => monthKey(row.date) === month));
  const count = (type: string) =>
    documents.data ? String(all.filter((d) => d.type === type).length) : "—";

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1600px] space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-r from-navy via-sky-950 to-navy px-5 py-5 text-navy-foreground shadow-card sm:px-7 sm:py-6">
        <div className="pointer-events-none absolute -right-12 -top-20 size-64 rounded-full bg-sky-300/10 blur-3xl" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-sky-400/10 to-transparent" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="h-12 w-1 shrink-0 rounded-full bg-primary" />
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold leading-tight sm:text-2xl">
                Welcome back
              </h1>
              <p className="mt-1 text-sm text-navy-foreground/75">
                Here&apos;s what&apos;s happening with your business today.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-navy-foreground shadow-sm backdrop-blur-sm">
            <CalendarDays className="size-4 text-primary" aria-hidden="true" />
            {formatLongDate(todayIso())}
          </div>
        </div>
      </div>

      {documents.isError && (
        <p role="alert" className="text-sm text-destructive">
          {documents.error.message}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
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
