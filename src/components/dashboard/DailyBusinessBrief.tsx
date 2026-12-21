import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  CreditCard,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatLongDate, formatMoney } from "@/services/calc";
import { classifyProfitLossPaymentCategory } from "@/services/profitLossRecords";
import { getDailyBusinessFollowUps } from "@/services/daily-business-brief";
import type { GrnInvoiceRecord, ProfitLossRecord } from "@/types";

interface DailyBusinessBriefProps {
  grnRecords: GrnInvoiceRecord[];
  grnLoading: boolean;
  grnError: Error | null;
  onRetryGrn: () => void;
  invoices: ProfitLossRecord[];
  invoicesLoading: boolean;
  invoicesError: Error | null;
  onRetryInvoices: () => void;
  currency: string;
  today: string;
}

function BriefStat({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof ClipboardCheck;
  tone: "amber" | "blue" | "green" | "rose";
}) {
  const tones = {
    amber:
      "border-amber-200/80 bg-amber-50/80 text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/[0.08] dark:text-amber-300",
    blue: "border-blue-200/80 bg-blue-50/80 text-blue-700 dark:border-blue-400/20 dark:bg-blue-400/[0.08] dark:text-blue-300",
    green:
      "border-emerald-200/80 bg-emerald-50/80 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[0.08] dark:text-emerald-300",
    rose: "border-rose-200/80 bg-rose-50/80 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/[0.08] dark:text-rose-300",
  };

  return (
    <div className={`rounded-2xl border p-3.5 ${tones[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] opacity-80">{label}</p>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
      </div>
      <p className="mt-2 truncate font-display text-xl font-bold leading-tight text-navy sm:text-2xl">
        {value}
      </p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">{detail}</p>
    </div>
  );
}

function FollowUpError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/[0.06] dark:text-rose-200 sm:flex-row sm:items-center sm:justify-between">
      <p role="alert">{message}</p>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>
        <RefreshCw aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}

export function DailyBusinessBrief({
  grnRecords,
  grnLoading,
  grnError,
  onRetryGrn,
  invoices,
  invoicesLoading,
  invoicesError,
  onRetryInvoices,
  currency,
  today,
}: DailyBusinessBriefProps) {
  const { pendingGrn, pendingPayments, pendingGrnValue, pendingPaymentValue, overduePayments } =
    getDailyBusinessFollowUps(grnRecords, invoices, today);
  const briefDate = new Intl.DateTimeFormat("en-AE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  const dateLabel = (value: string) => (value ? formatLongDate(value) : "Date not recorded");

  return (
    <section
      aria-labelledby="daily-business-brief-title"
      className="relative isolate overflow-hidden rounded-[26px] border border-slate-200/80 bg-gradient-to-br from-[#0B1C3A] via-[#12375E] to-[#0B665D] p-4 text-white shadow-xl shadow-slate-950/10 sm:p-6"
    >
      <div
        className="pointer-events-none absolute -right-20 -top-24 -z-10 size-72 rounded-full bg-cyan-300/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-36 left-[38%] -z-10 size-72 rounded-full bg-emerald-300/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-cyan-100">
              <Sparkles className="size-3" aria-hidden="true" />
              Daily Business Brief
            </span>
            <h2
              id="daily-business-brief-title"
              className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Aaj ke follow-ups
            </h2>
            <p className="mt-1 text-sm leading-5 text-blue-100/80">
              Pending GRNs aur customer payments — sab se zaroori kaam pehle.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2 text-xs font-medium text-white/85">
            <CalendarDays className="size-4 text-cyan-200" aria-hidden="true" />
            <time dateTime={today}>{briefDate}</time>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          <BriefStat
            label="GRN pending"
            value={grnLoading ? "—" : String(pendingGrn.length)}
            detail={
              grnLoading
                ? "Loading PO tracker"
                : `${formatMoney(pendingGrnValue, currency)} PO value`
            }
            icon={ClipboardCheck}
            tone="amber"
          />
          <BriefStat
            label="Payment follow-ups"
            value={invoicesLoading ? "—" : String(pendingPayments.length)}
            detail={invoicesLoading ? "Loading receivables" : "Unpaid customer invoices"}
            icon={CreditCard}
            tone="blue"
          />
          <BriefStat
            label="To collect"
            value={invoicesLoading ? "—" : formatMoney(pendingPaymentValue, currency)}
            detail="Total outstanding invoice value"
            icon={Clock3}
            tone="green"
          />
          <BriefStat
            label="30+ days overdue"
            value={invoicesLoading ? "—" : String(overduePayments.length)}
            detail="Prioritize these payment calls"
            icon={CircleAlert}
            tone="rose"
          />
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-white/15 bg-white/[0.96] p-3.5 text-navy shadow-lg shadow-slate-950/10 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
                  <ClipboardCheck className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold">GRN follow-ups</h3>
                  <p className="text-[11px] text-muted-foreground">Delivered POs waiting for GRN</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0 rounded-xl">
                <Link to="/grn&invoicesupdated">
                  Open tracker
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
            {grnError ? (
              <FollowUpError message={grnError.message} onRetry={onRetryGrn} />
            ) : grnLoading ? (
              <p className="rounded-xl bg-slate-50 px-3 py-5 text-center text-xs text-muted-foreground">
                Loading GRN follow-ups…
              </p>
            ) : pendingGrn.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-4 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                No delivered POs are waiting for a GRN.
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {pendingGrn.slice(0, 5).map((record) => (
                  <li
                    key={record.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{record.poNumber}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        Delivered · waiting for GRN · updated{" "}
                        {dateLabel(record.updatedAt.slice(0, 10))}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-xs font-semibold tabular-nums">
                      {formatMoney(record.poValue, currency)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {pendingGrn.length > 5 && !grnError && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Showing 5 of {pendingGrn.length} pending GRNs.
              </p>
            )}
          </div>

          <div className="min-w-0 rounded-2xl border border-white/15 bg-white/[0.96] p-3.5 text-navy shadow-lg shadow-slate-950/10 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-800">
                  <CreditCard className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold">Customer payment follow-ups</h3>
                  <p className="text-[11px] text-muted-foreground">Overdue invoices appear first</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0 rounded-xl">
                <Link to="/profit-loss">
                  Open receivables
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </div>
            {invoicesError ? (
              <FollowUpError message={invoicesError.message} onRetry={onRetryInvoices} />
            ) : invoicesLoading ? (
              <p className="rounded-xl bg-slate-50 px-3 py-5 text-center text-xs text-muted-foreground">
                Loading payment follow-ups…
              </p>
            ) : pendingPayments.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-4 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                No unpaid customer invoices to follow up.
              </div>
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {pendingPayments.slice(0, 5).map((record) => {
                  const overdue = classifyProfitLossPaymentCategory(record, today) === "overdue";
                  return (
                    <li
                      key={record.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <p className="truncate text-xs font-bold">{record.invoiceNumber}</p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold ${
                              overdue ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {overdue ? "30+ DAYS" : "FOLLOW UP"}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {record.customerName} · {dateLabel(record.invoiceDate)}
                        </p>
                      </div>
                      <p className="shrink-0 text-right text-xs font-semibold tabular-nums">
                        {formatMoney(record.invoiceAmount, currency)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {pendingPayments.length > 5 && !invoicesError && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                Showing 5 of {pendingPayments.length} unpaid invoices.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
