import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Clock3,
  FileText,
  Gauge,
  Handshake,
  LayoutGrid,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  TriangleAlert,
  Trash2,
  Truck,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyState, Field, SectionCard } from "@/components/common/ui";
import { DailyBusinessBrief } from "@/components/dashboard/DailyBusinessBrief";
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
  useGrnInvoiceTracker,
  useProfitLossRecords,
  useRemoveSupplier,
  useSaveSupplier,
  useSettings,
  useSuppliers,
} from "@/hooks/use-data";
import {
  documentTotals,
  formatLongDate,
  formatMoney,
  formatMonth,
  monthKey,
  pnlSummary,
  todayIso,
} from "@/services/calc";
import {
  classifyProfitLossPaymentCategory,
  summarizeProfitLossPaymentStatuses,
  type ProfitLossPaymentCategory,
} from "@/services/profitLossRecords";
import { DOC_LABELS, DOC_ROUTES, type ProfitLossRecord, type SupplierRecord } from "@/types";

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
  search,
  accent = "orange",
}: {
  label: string;
  value: string;
  caption: string;
  icon: LucideIcon;
  to: "/quotation" | "/delivery-note" | "/tax-invoice" | "/history";
  search?: { type: "tax_invoice" };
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
  const linkProps = to === "/history" && search ? { to, search } : { to };

  return (
    <Link
      {...linkProps}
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

function getInvoiceAgeInDays(invoiceDate: string, today: string) {
  const invoiceTime = Date.parse(`${invoiceDate}T00:00:00.000Z`);
  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  return Number.isFinite(invoiceTime)
    ? Math.max(0, Math.floor((todayTime - invoiceTime) / (24 * 60 * 60 * 1000)))
    : 0;
}

function getPaymentAgeDetail(
  record: ProfitLossRecord,
  category: ProfitLossPaymentCategory,
  today: string,
) {
  if (category === "paid") return "Payment recorded";

  const invoiceTime = Date.parse(`${record.invoiceDate}T00:00:00.000Z`);
  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  if (!Number.isFinite(invoiceTime)) return "Invoice date unavailable";
  if (invoiceTime > todayTime) return "Future-dated invoice";

  const ageDays = getInvoiceAgeInDays(record.invoiceDate, today);
  return category === "overdue"
    ? `${ageDays - 30} days past the 30-day limit`
    : `${30 - ageDays} days until the 30-day limit`;
}

function Dashboard() {
  const documents = useAllDocuments();
  const profitLossRecords = useProfitLossRecords();
  const grnInvoiceTracker = useGrnInvoiceTracker();
  const financials = useFinancials();
  const activity = useActivity();
  const settings = useSettings();
  const [finderOpen, setFinderOpen] = useState(false);
  const [selectedPaymentStatus, setSelectedPaymentStatus] =
    useState<ProfitLossPaymentCategory | null>(null);
  const all = documents.data ?? [];
  const currency = settings.data?.currency ?? "AED";
  const month = monthKey(todayIso());
  const summary = pnlSummary((financials.data ?? []).filter((row) => monthKey(row.date) === month));
  const today = todayIso();
  const records = profitLossRecords.data ?? [];
  const paymentSummary = summarizeProfitLossPaymentStatuses(records, today);
  const recordsByPaymentStatus: Record<ProfitLossPaymentCategory, ProfitLossRecord[]> = {
    paid: [],
    processing: [],
    overdue: [],
  };
  for (const record of records) {
    recordsByPaymentStatus[classifyProfitLossPaymentCategory(record, today)].push(record);
  }
  const totalInvoiceAmount = (items: ProfitLossRecord[]) =>
    items.reduce((total, record) => total + record.invoiceAmount, 0);
  const paidRecords = recordsByPaymentStatus.paid;
  const processingRecords = recordsByPaymentStatus.processing;
  const overdueRecords = recordsByPaymentStatus.overdue;
  const paymentChart = [
    {
      key: "paid",
      label: "Paid",
      legendLabel: "Paid",
      cardLabel: "Paid",
      detail: "Invoices settled",
      cardDetail: "Invoices that are fully paid",
      value: paymentSummary.paid,
      amount: totalInvoiceAmount(paidRecords),
      color: "#16a34a",
      surface:
        "border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-emerald-50/70 to-card dark:border-emerald-400/20 dark:from-emerald-400/[0.08]",
      iconHalo: "bg-emerald-200/60",
      iconSurface: "bg-emerald-600 text-white shadow-emerald-700/25",
      dividerSurface: "border-emerald-400/80",
      badgeSurface:
        "bg-emerald-200/80 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200",
      buttonSurface: "bg-emerald-700 text-white hover:bg-emerald-800",
      trackSurface: "bg-emerald-900/10",
      icon: CheckCircle2,
      records: paidRecords,
    },
    {
      key: "processing",
      label: "Processing",
      legendLabel: "Processing",
      cardLabel: "Processing",
      detail: "Unpaid · under 30 days",
      cardDetail: "Invoices under review / in process",
      value: paymentSummary.processing,
      amount: totalInvoiceAmount(processingRecords),
      color: "#eab308",
      surface:
        "border-amber-200/80 bg-gradient-to-r from-amber-50 via-amber-50/70 to-card dark:border-amber-400/20 dark:from-amber-400/[0.08]",
      iconHalo: "bg-amber-200/60",
      iconSurface: "bg-amber-500 text-white shadow-amber-600/25",
      dividerSurface: "border-amber-400/80",
      badgeSurface: "bg-amber-200/80 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200",
      buttonSurface: "bg-amber-500 text-white hover:bg-amber-600",
      trackSurface: "bg-amber-900/10",
      icon: Clock3,
      records: processingRecords,
    },
    {
      key: "overdue",
      label: "Overdue unpaid",
      legendLabel: "Overdue",
      cardLabel: "Overdue Invoices",
      detail: "30+ days outstanding",
      cardDetail: "Invoices past due date",
      value: paymentSummary.overdue,
      amount: totalInvoiceAmount(overdueRecords),
      color: "#dc2626",
      surface:
        "border-rose-200/80 bg-gradient-to-r from-rose-50 via-rose-50/70 to-card dark:border-rose-400/20 dark:from-rose-400/[0.08]",
      iconHalo: "bg-rose-200/60",
      iconSurface: "bg-red-600 text-white shadow-red-700/25",
      dividerSurface: "border-red-400/80",
      badgeSurface: "bg-rose-200/80 text-rose-900 dark:bg-rose-400/20 dark:text-rose-200",
      buttonSurface: "bg-red-600 text-white hover:bg-red-700",
      trackSurface: "bg-red-900/10",
      icon: TriangleAlert,
      records: overdueRecords,
    },
  ] satisfies Array<{
    key: ProfitLossPaymentCategory;
    label: string;
    legendLabel: string;
    cardLabel: string;
    detail: string;
    cardDetail: string;
    value: number;
    amount: number;
    color: string;
    surface: string;
    iconHalo: string;
    iconSurface: string;
    dividerSurface: string;
    badgeSurface: string;
    buttonSurface: string;
    trackSurface: string;
    icon: LucideIcon;
    records: ProfitLossRecord[];
  }>;
  const selectedPaymentGroup = selectedPaymentStatus
    ? paymentChart.find((item) => item.key === selectedPaymentStatus)
    : undefined;
  const SelectedPaymentIcon = selectedPaymentGroup?.icon;
  const selectedPaymentRecords = selectedPaymentGroup
    ? [...selectedPaymentGroup.records].sort((a, b) =>
        selectedPaymentStatus === "paid"
          ? b.invoiceDate.localeCompare(a.invoiceDate)
          : getInvoiceAgeInDays(b.invoiceDate, today) - getInvoiceAgeInDays(a.invoiceDate, today),
      )
    : [];
  const count = (type: string) =>
    documents.data ? String(all.filter((d) => d.type === type).length) : "—";

  return (
    <div className="dashboard-page mx-auto w-full max-w-[1600px] space-y-6">
      {(documents.isError || profitLossRecords.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {documents.error?.message ?? profitLossRecords.error?.message}
        </p>
      )}

      <DailyBusinessBrief
        grnRecords={grnInvoiceTracker.data ?? []}
        grnLoading={grnInvoiceTracker.isPending}
        grnError={grnInvoiceTracker.error}
        onRetryGrn={() => void grnInvoiceTracker.refetch()}
        invoices={records}
        invoicesLoading={profitLossRecords.isPending}
        invoicesError={profitLossRecords.error}
        onRetryInvoices={() => void profitLossRecords.refetch()}
        currency={currency}
        today={today}
      />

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
          to="/history"
          search={{ type: "tax_invoice" }}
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
          <div className="grid items-stretch gap-4 sm:grid-cols-[minmax(220px,0.8fr)_minmax(260px,1.2fr)]">
            <div className="flex min-h-[546px] flex-col overflow-hidden rounded-2xl border border-blue-200/80 bg-white shadow-lg shadow-blue-950/10 dark:bg-card">
              <div className="relative flex min-h-[82px] items-center gap-3 overflow-hidden bg-gradient-to-r from-blue-700 via-blue-800 to-blue-950 px-4 py-3 text-white">
                <Wallet className="size-10 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white/90 sm:text-base">
                    Total Receivables
                  </p>
                  <p className="mt-0.5 truncate font-display text-xl font-bold tabular-nums sm:text-2xl">
                    {formatMoney(
                      totalInvoiceAmount(processingRecords) + totalInvoiceAmount(overdueRecords),
                      currency,
                    )}
                  </p>
                </div>
                <span className="relative ml-auto grid h-12 w-14 shrink-0 grid-cols-4 items-end justify-items-center gap-1 opacity-70">
                  <span className="h-4 w-2.5 rounded-t-sm bg-sky-300/70" />
                  <span className="h-6 w-2.5 rounded-t-sm bg-sky-300/75" />
                  <span className="h-8 w-2.5 rounded-t-sm bg-sky-300/80" />
                  <span className="h-10 w-2.5 rounded-t-sm bg-sky-300/85" />
                  <ArrowUpRight
                    className="absolute -right-0.5 -top-1 size-6 text-sky-200"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div className="flex flex-1 flex-col bg-gradient-to-b from-white via-white to-blue-50/60 dark:from-card dark:via-card dark:to-blue-950/20">
                <div className="relative mx-auto h-[256px] w-full max-w-[320px] px-3 pt-1 sm:h-[268px]">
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
                        formatter={(value, name) => [
                          `${value} invoice${value === 1 ? "" : "s"}`,
                          name,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-3xl font-bold leading-none text-navy sm:text-4xl">
                      {paymentSummary.total}
                    </span>
                    <span className="mt-1 text-xs font-semibold text-navy">
                      {paymentSummary.total === 1 ? "Invoice" : "Invoices"}
                    </span>
                    <span className="my-1.5 h-px w-24 bg-blue-200" />
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Total Outstanding
                    </span>
                  </div>
                </div>
                <div className="mx-5 h-px bg-blue-100 dark:bg-blue-900/40" />
                <div className="grid gap-1 px-5 py-3">
                  {paymentChart.map((item) => {
                    const share =
                      paymentSummary.total > 0 ? (item.value / paymentSummary.total) * 100 : 0;
                    return (
                      <div
                        key={item.key}
                        className="grid grid-cols-[12px_minmax(0,1fr)_36px_58px] items-center gap-2 text-sm"
                      >
                        <span
                          className="size-3 rounded-full"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-navy">{item.legendLabel}</span>
                        <span className="text-right font-semibold tabular-nums text-navy">
                          {item.value}
                        </span>
                        <span className="text-right font-medium tabular-nums text-muted-foreground">
                          {share.toFixed(2)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="relative mt-auto flex min-h-[94px] items-center gap-3 overflow-hidden px-5 py-3">
                  <svg
                    className="absolute inset-0 size-full"
                    viewBox="0 0 400 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M0 34 C65 20 100 48 170 44 C250 40 315 18 400 8 L400 100 L0 100 Z"
                      fill="#dbeafe"
                    />
                    <path
                      d="M0 58 C75 42 110 70 190 66 C275 62 335 42 400 30 L400 100 L0 100 Z"
                      fill="#bfdbfe"
                      fillOpacity="0.88"
                    />
                  </svg>
                  <Handshake
                    className="relative z-10 size-9 shrink-0 text-blue-800"
                    aria-hidden="true"
                  />
                  <p className="relative z-10 text-xs font-bold leading-4 text-blue-950 sm:text-sm">
                    Reliable Sourcing.
                    <br />
                    Trusted Partnerships.
                  </p>
                </div>
              </div>
            </div>
            <div className="grid gap-3">
              {paymentChart.map((item) => {
                const share =
                  paymentSummary.total > 0 ? (item.value / paymentSummary.total) * 100 : 0;
                const Icon = item.icon;

                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={`${item.label}: ${item.value} invoices worth ${formatMoney(item.amount, currency)}. View details.`}
                    aria-haspopup="dialog"
                    onClick={() => setSelectedPaymentStatus(item.key)}
                    className={`group grid min-h-[154px] w-full grid-cols-[64px_minmax(0,1fr)_112px] grid-rows-[1fr_auto] gap-x-3 rounded-2xl border p-3 text-left shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-[174px] sm:grid-cols-[96px_minmax(0,1fr)_140px] sm:gap-x-4 sm:p-4 ${item.surface}`}
                  >
                    <span className="col-start-1 row-start-1 grid place-items-center">
                      <span
                        className={`grid size-14 place-items-center rounded-full p-1.5 sm:size-[92px] sm:p-2 ${item.iconHalo}`}
                      >
                        <span
                          className={`grid size-full place-items-center rounded-full shadow-lg ${item.iconSurface}`}
                        >
                          <Icon className="size-7 sm:size-9" strokeWidth={2.5} aria-hidden="true" />
                        </span>
                      </span>
                    </span>
                    <span className="col-start-2 row-start-1 flex min-w-0 flex-col justify-center py-1">
                      <span className="truncate text-base font-bold text-navy sm:text-xl">
                        {item.cardLabel}
                      </span>
                      <span className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
                        {item.cardDetail}
                      </span>
                      <span className="mt-1.5 truncate font-display text-xl font-bold leading-tight text-navy sm:mt-2 sm:text-[30px]">
                        {formatMoney(item.amount, currency)}
                      </span>
                    </span>
                    <span
                      className={`col-start-3 row-span-2 row-start-1 flex min-w-0 flex-col items-center justify-between border-l py-1 pl-2 sm:pl-4 ${item.dividerSurface}`}
                    >
                      <span className="flex flex-col items-center">
                        <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy sm:text-3xl">
                          {item.value}
                        </span>
                        <span className="mt-1 text-[11px] text-navy sm:text-sm">Invoices</span>
                        <span
                          className={`mt-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums sm:px-3 sm:text-sm ${item.badgeSurface}`}
                        >
                          {share.toFixed(2)}%
                        </span>
                      </span>
                      <span
                        className={`inline-flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 py-2 text-[10px] font-bold shadow-sm transition group-hover:brightness-110 sm:gap-1.5 sm:px-3 sm:text-xs ${item.buttonSurface}`}
                      >
                        View Details
                        <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                      </span>
                    </span>
                    <div
                      className={`col-span-2 col-start-1 row-start-2 mt-3 h-2.5 overflow-hidden rounded-full ${item.trackSurface}`}
                      role="progressbar"
                      aria-label={`${item.label} share of invoices`}
                      aria-valuemin={0}
                      aria-valuemax={paymentSummary.total}
                      aria-valuenow={item.value}
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-500"
                        style={{ backgroundColor: item.color, width: `${share}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </SectionCard>

      <Dialog
        open={Boolean(selectedPaymentStatus)}
        onOpenChange={(open) => {
          if (!open) setSelectedPaymentStatus(null);
        }}
      >
        <DialogContent className="max-w-3xl gap-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedPaymentGroup && (
                <span
                  className={`grid size-9 place-items-center rounded-xl ${selectedPaymentGroup.iconSurface}`}
                >
                  {SelectedPaymentIcon && (
                    <SelectedPaymentIcon className="size-4" aria-hidden="true" />
                  )}
                </span>
              )}
              {selectedPaymentGroup?.label} invoices
            </DialogTitle>
            <DialogDescription>
              {selectedPaymentGroup?.detail} · {selectedPaymentGroup?.value} invoice
              {selectedPaymentGroup?.value === 1 ? "" : "s"} ·{" "}
              {formatMoney(selectedPaymentGroup?.amount ?? 0, currency)} total invoice value
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {selectedPaymentRecords.length === 0 ? (
              <EmptyState>No invoices in this payment-status group.</EmptyState>
            ) : (
              selectedPaymentRecords.map((record) => (
                <div
                  key={record.id}
                  className="grid gap-3 rounded-xl border border-border/70 bg-background/70 p-3 sm:grid-cols-[minmax(0,1.3fr)_auto_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy">
                      {record.invoiceNumber}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {record.customerName} · {formatLongDate(record.invoiceDate)}
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                      {selectedPaymentStatus
                        ? getPaymentAgeDetail(record, selectedPaymentStatus, today)
                        : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Invoice value
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-navy">
                      {formatMoney(record.invoiceAmount, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Profit / loss
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-navy">
                      {formatMoney(record.profitLoss, currency)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="flex justify-end border-t border-border/70 pt-3">
            <Button asChild size="sm" className="gap-1.5">
              <Link to="/profit-loss">
                Open Profit &amp; Loss
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <SectionCard
          title="Recent documents"
          className="overflow-hidden rounded-2xl border-border/70 shadow-lg shadow-slate-900/5"
          actions={
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary">
                {documents.isPending ? "Loading" : `${all.length} saved`}
              </span>
              <Button asChild variant="outline" size="sm" className="gap-1.5 rounded-xl">
                <Link to="/history">
                  View all
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          }
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Latest documents from your workspace</p>
            {!documents.isPending && all.length > 0 && (
              <span className="text-[11px] font-medium text-muted-foreground">
                Showing {Math.min(all.length, 6)} of {all.length}
              </span>
            )}
          </div>
          {documents.isPending ? (
            <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 px-5 py-12 text-center text-sm text-muted-foreground">
              Loading recent documents…
            </div>
          ) : all.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-slate-50 p-5 text-center dark:border-blue-400/20 dark:from-blue-400/[0.06] dark:via-card dark:to-card">
              <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300">
                <FileText className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-navy">Your document space is ready</p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
                Create a quotation, delivery note, or tax invoice and your latest work will appear
                here.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button asChild size="sm" variant="outline" className="rounded-xl">
                  <Link to="/quotation">New quotation</Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="rounded-xl">
                  <Link to="/delivery-note">New delivery note</Link>
                </Button>
                <Button asChild size="sm" className="rounded-xl">
                  <Link to="/tax-invoice">New tax invoice</Link>
                </Button>
              </div>
            </div>
          ) : (
            <ul className="space-y-2">
              {all.slice(0, 6).map((d) => (
                <li key={d.id}>
                  <Link
                    to={DOC_ROUTES[d.type]}
                    search={{ id: d.id }}
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border/60 bg-gradient-to-r from-background/90 to-card p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-4 sm:p-3.5"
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
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="block truncate text-sm font-semibold text-navy">
                          {d.number}
                        </span>
                        <span className="hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary sm:inline-flex">
                          {DOC_LABELS[d.type]}
                        </span>
                      </span>
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {d.customer.name || "No customer"}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-right">
                        <span className="block text-sm font-semibold tabular-nums text-navy">
                          {formatMoney(documentTotals(d).total, d.currency)}
                        </span>
                        <span className="mt-1 block text-[10px] font-medium text-muted-foreground">
                          {formatLongDate(d.date)}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="hidden size-4 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary sm:block"
                        aria-hidden="true"
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Recent activity"
          className="overflow-hidden rounded-2xl border-border/70 shadow-lg shadow-slate-900/5"
          actions={
            <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-sky-700 dark:text-sky-300">
              {activity.isPending ? "Loading" : `${(activity.data ?? []).length} updates`}
            </span>
          }
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">A live timeline of document changes</p>
            {(activity.data ?? []).length > 0 && (
              <span className="text-[11px] font-medium text-muted-foreground">Newest first</span>
            )}
          </div>
          {activity.isPending ? (
            <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 px-5 py-12 text-center text-sm text-muted-foreground">
              Loading recent activity…
            </div>
          ) : (activity.data ?? []).length === 0 ? (
            <div className="flex min-h-[190px] flex-col items-center justify-center rounded-2xl border border-dashed border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-slate-50 px-5 py-6 text-center dark:border-sky-400/20 dark:from-sky-400/[0.06] dark:via-card dark:to-card">
              <span className="grid size-11 place-items-center rounded-2xl bg-sky-100 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300">
                <Activity className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-semibold text-navy">No recent activity yet</p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                When a document is saved or removed, its update and timestamp will appear in this
                timeline.
              </p>
              <Button asChild size="sm" variant="outline" className="mt-4 gap-1.5 rounded-xl">
                <Link to="/history">
                  Browse document history
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="relative space-y-0 before:absolute before:bottom-5 before:left-[17px] before:top-5 before:w-px before:bg-gradient-to-b before:from-sky-400 before:via-border before:to-transparent">
              {(activity.data ?? []).slice(0, 8).map((entry) => (
                <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                  <span className="relative z-10 mt-0.5 grid size-9 shrink-0 place-items-center rounded-full border border-sky-200 bg-white text-sky-700 shadow-sm dark:border-sky-400/20 dark:bg-card dark:text-sky-300">
                    <Activity className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 rounded-xl border border-border/60 bg-gradient-to-r from-background/90 to-card px-3.5 py-3 shadow-sm transition hover:border-sky-200 hover:shadow-md">
                    <span className="flex items-start justify-between gap-3">
                      <span className="block text-sm font-medium leading-5 text-navy">
                        {entry.message}
                      </span>
                      {entry.id === activity.data?.[0]?.id && (
                        <span className="shrink-0 rounded-full bg-sky-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                          Latest
                        </span>
                      )}
                    </span>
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
          {(activity.data ?? []).length > 0 && (
            <div className="mt-4 flex justify-end border-t border-border/70 pt-3">
              <Button asChild variant="ghost" size="sm" className="gap-1.5">
                <Link to="/history">
                  Browse document history
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}
        </SectionCard>
      </div>
      <SuppliersFinderDialog open={finderOpen} onOpenChange={setFinderOpen} />
    </div>
  );
}
