import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  CircleAlert,
  ClipboardCheck,
  CreditCard,
  GripVertical,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useAppPreferences,
  useGrnInvoiceTracker,
  useProfitLossRecords,
  useSaveAppPreferences,
  useSettings,
} from "@/hooks/use-data";
import { formatLongDate, formatMoney, todayIso } from "@/services/calc";
import {
  getDailyBusinessFollowUps,
  millisecondsUntilNextLocalMidnight,
} from "@/services/daily-business-brief";
import { useDraggableControl } from "@/hooks/use-draggable-control";

type FollowUpItem = {
  id: string;
  kind: "grn" | "payment";
  title: string;
  detail: string;
  amount: number;
  attentionLabel?: string;
};

export function DailyBusinessBrief({ userId }: { userId: string }) {
  const [minimized, setMinimized] = useState(false);
  const [capsuleVisible, setCapsuleVisible] = useState(false);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [today, setToday] = useState(() => todayIso());
  const collapseTimerRef = useRef<number | null>(null);
  const grnQuery = useGrnInvoiceTracker();
  const invoicesQuery = useProfitLossRecords();
  const refetchGrn = grnQuery.refetch;
  const refetchInvoices = invoicesQuery.refetch;
  const preferences = useAppPreferences();
  const savePreferences = useSaveAppPreferences();
  const settings = useSettings();
  const controlDrag = useDraggableControl(userId, "followUps");
  const savedChecklist = preferences.data?.dailyFollowUpChecklists?.[userId];
  const { pendingGrn, pendingPayments, pendingPaymentValue, overduePayments } =
    getDailyBusinessFollowUps(grnQuery.data ?? [], invoicesQuery.data ?? [], today);
  const currency = settings.data?.currency ?? "AED";

  const clearCollapseTimer = useCallback(() => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  }, []);

  const scheduleCollapse = useCallback(() => {
    clearCollapseTimer();
    collapseTimerRef.current = window.setTimeout(() => {
      setCapsuleVisible(false);
      setMinimized(true);
      collapseTimerRef.current = null;
    }, 2000);
  }, [clearCollapseTimer]);

  useEffect(
    () => () => {
      clearCollapseTimer();
    },
    [clearCollapseTimer],
  );

  const refreshForNewDay = useCallback(() => {
    const currentDay = todayIso();
    if (currentDay === today) return;
    setToday(currentDay);
    void Promise.all([refetchGrn(), refetchInvoices()]);
  }, [refetchGrn, refetchInvoices, today]);

  const items = useMemo<FollowUpItem[]>(
    () => [
      ...pendingGrn.map((record) => ({
        id: `grn:${record.id}`,
        kind: "grn" as const,
        title: record.poNumber,
        detail: `Delivered · waiting for GRN · updated ${formatLongDate(record.updatedAt.slice(0, 10))}`,
        amount: record.poValue,
      })),
      ...(pendingPayments.length > 0
        ? [
            {
              id: "payments:daily",
              kind: "payment" as const,
              title: "Send payment follow-up emails",
              detail:
                overduePayments.length > 0
                  ? `${pendingPayments.length} unpaid invoices · ${overduePayments.length} overdue`
                  : `${pendingPayments.length} unpaid invoices · none over 30 days`,
              amount: pendingPaymentValue,
              attentionLabel:
                overduePayments.length > 0 ? `${overduePayments.length} overdue` : undefined,
            },
          ]
        : []),
    ],
    [overduePayments.length, pendingGrn, pendingPaymentValue, pendingPayments.length],
  );
  const openCount = items.filter((item) => !completedIds.includes(item.id)).length;
  const completedCount = items.length - openCount;
  const dataLoading = grnQuery.isPending || invoicesQuery.isPending;
  const dataError = grnQuery.isError || invoicesQuery.isError;
  const allDone = !dataLoading && !dataError && items.length > 0 && openCount === 0;
  const noFollowUps = !dataLoading && !dataError && items.length === 0;
  const todayLabel = new Intl.DateTimeFormat("en-AE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${today}T12:00:00`));

  useEffect(() => {
    if (!savedChecklist || savedChecklist.date !== today) {
      setCompletedIds([]);
      return;
    }
    setCompletedIds(savedChecklist.completedIds);
  }, [savedChecklist, today]);

  useEffect(() => {
    const timer = window.setTimeout(refreshForNewDay, millisecondsUntilNextLocalMidnight());
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshForNewDay();
    };
    window.addEventListener("focus", refreshForNewDay);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refreshForNewDay);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshForNewDay]);

  const markFollowUp = (id: string, checked: boolean) => {
    if (!preferences.data) {
      toast.error("Follow-up status is still loading. Please try again.");
      return;
    }
    const previousIds = completedIds;
    const nextIds = checked
      ? [...new Set([...completedIds, id])]
      : completedIds.filter((completedId) => completedId !== id);
    setCompletedIds(nextIds);
    savePreferences.mutate(
      {
        ...preferences.data,
        dailyFollowUpChecklists: {
          ...preferences.data.dailyFollowUpChecklists,
          [userId]: { date: today, completedIds: nextIds },
        },
      },
      {
        onError: (error) => {
          setCompletedIds(previousIds);
          toast.error(error.message || "Could not save this follow-up status.");
        },
      },
    );
  };

  const retryData = () => {
    void Promise.all([grnQuery.refetch(), invoicesQuery.refetch()]);
  };

  const panel = (
    <section
      aria-labelledby="daily-follow-up-title"
      onMouseEnter={clearCollapseTimer}
      onMouseLeave={scheduleCollapse}
      className="fixed bottom-32 right-3 top-[120px] z-30 flex w-[calc(100vw-1.5rem)] max-w-[440px] origin-right flex-col overflow-hidden rounded-[24px] border border-slate-200 bg-white text-slate-900 shadow-[0_24px_80px_rgba(10,25,55,0.3)] animate-in fade-in-0 zoom-in-95 slide-in-from-right-8 duration-300 sm:right-6 xl:top-[72px]"
    >
      <header
        className="relative overflow-hidden bg-gradient-to-br from-[#102A56] via-[#164274] to-[#0A7166] px-4 py-3 text-white sm:px-5"
      >
        <div
          className="pointer-events-none absolute -right-10 -top-14 size-40 rounded-full bg-cyan-300/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-cyan-100">
            <Sparkles className="size-3" aria-hidden="true" />
            <span>Daily follow-up desk</span>
            <GripVertical className="size-3 text-white/55" aria-hidden="true" />
          </span>
          <div className="flex items-center gap-1.5">
            <span className="hidden items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-[10px] text-white/90 sm:inline-flex">
              <CalendarDays className="size-3.5 text-cyan-200" aria-hidden="true" />
              <time dateTime={today}>{todayLabel}</time>
            </span>
            <button
              type="button"
              onClick={() => {
                setCapsuleVisible(false);
                setMinimized(true);
              }}
              className="grid size-7 shrink-0 place-items-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              aria-label="Minimize daily follow-ups"
              title="Minimize"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <h2
          id="daily-follow-up-title"
          className="relative mt-2 font-display text-lg font-bold tracking-tight sm:text-xl"
        >
          Daily follow-ups
        </h2>
        <p className="relative mt-0.5 text-[11px] text-blue-100/85">
          Your GRN queue and customer payment priorities.
        </p>
        <time
          dateTime={today}
          className="relative mt-1 block text-[10px] text-blue-100/70 sm:hidden"
        >
          {todayLabel}
        </time>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/80 p-3">
          <div className="rounded-xl border border-amber-100 bg-amber-50 px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wide text-amber-700">
              GRN pending
            </p>
            <p className="mt-1 font-display text-lg font-bold leading-none text-slate-900">
              {grnQuery.isPending ? "—" : pendingGrn.length}
            </p>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50 px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wide text-blue-700">Payments</p>
            <p className="mt-1 font-display text-lg font-bold leading-none text-slate-900">
              {invoicesQuery.isPending ? "—" : pendingPayments.length}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-2.5 py-2">
            <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-700">
              To collect
            </p>
            <p className="mt-1 truncate font-display text-sm font-bold leading-5 text-slate-900">
              {invoicesQuery.isPending ? "—" : formatMoney(pendingPaymentValue, currency)}
            </p>
          </div>
        </div>

        {dataError && (
          <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
            <p role="alert" className="text-xs text-rose-800">
              {grnQuery.error?.message ??
                invoicesQuery.error?.message ??
                "Could not load follow-ups."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={retryData}>
              <RefreshCw aria-hidden="true" />
              Retry
            </Button>
          </div>
        )}

        {preferences.isError && (
          <p
            role="alert"
            className="mx-3 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            Follow-up completion could not be loaded. Please refresh and try again.
          </p>
        )}

        {dataLoading ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Preparing today's follow-ups…
          </div>
        ) : noFollowUps || allDone ? (
          <div className="px-5 py-8 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-base font-bold text-slate-900">
              {noFollowUps ? "You're all caught up" : "Today's follow-ups are complete"}
            </h3>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
              {noFollowUps
                ? "No GRN or customer payment follow-ups are due right now."
                : `Great work — all ${items.length} follow-ups have been marked complete for today.`}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
              <div>
                <p className="text-xs font-bold text-slate-900">Today's action list</p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  Mark each action complete after you've followed up.
                </p>
              </div>
              {items.length > 0 && (
                <span className="text-[10px] font-semibold tabular-nums text-slate-500">
                  {completedCount}/{items.length} done
                </span>
              )}
            </div>
            {items.length > 0 && (
              <div className="mx-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-[width]"
                  style={{ width: `${(completedCount / items.length) * 100}%` }}
                />
              </div>
            )}

            {pendingGrn.length > 0 && (
              <FollowUpGroup
                title="GRN pending"
                count={pendingGrn.length}
                icon={ClipboardCheck}
                iconTone="amber"
                linkTo="/grn&invoicesupdated"
                linkLabel="Open tracker"
              >
                {items
                  .filter((item) => item.kind === "grn")
                  .map((item) => (
                    <FollowUpRow
                      key={item.id}
                      item={item}
                      currency={currency}
                      checked={completedIds.includes(item.id)}
                      disabled={
                        preferences.isPending || preferences.isError || savePreferences.isPending
                      }
                      onCheckedChange={(checked) => markFollowUp(item.id, checked)}
                    />
                  ))}
              </FollowUpGroup>
            )}

            {pendingPayments.length > 0 && (
              <FollowUpGroup
                title="Payment collection"
                count={pendingPayments.length}
                icon={CreditCard}
                iconTone="blue"
                linkTo="/profit-loss"
                linkLabel="Open receivables"
              >
                {items
                  .filter((item) => item.kind === "payment")
                  .map((item) => (
                    <FollowUpRow
                      key={item.id}
                      item={item}
                      currency={currency}
                      checked={completedIds.includes(item.id)}
                      disabled={
                        preferences.isPending || preferences.isError || savePreferences.isPending
                      }
                      onCheckedChange={(checked) => markFollowUp(item.id, checked)}
                    />
                  ))}
              </FollowUpGroup>
            )}
          </>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-2.5">
        <p className="text-[10px] text-slate-500">
          {allDone
            ? "Status saved for today"
            : `${formatMoney(
                pendingGrn.reduce((sum, record) => sum + record.poValue, 0),
                currency,
              )} PO value · ${formatMoney(pendingPaymentValue, currency)} receivable`}
        </p>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500">
          <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          MAS TECH
        </span>
      </footer>
    </section>
  );

  if (minimized) {
    if (!capsuleVisible) {
      return (
        <button
          type="button"
          {...controlDrag.handlers}
          style={controlDrag.style}
          onClick={() => setCapsuleVisible(true)}
          onMouseEnter={() => setCapsuleVisible(true)}
          aria-label="Show daily follow-ups"
          data-floating-control="followUps"
          title="Show daily follow-ups"
          className={`group fixed bottom-32 right-0 z-30 grid size-11 touch-none cursor-grab place-items-center rounded-l-xl border border-r-0 border-white/20 text-white shadow-lg transition-all duration-300 hover:-translate-x-1 hover:shadow-[0_12px_32px_rgba(16,42,86,0.45)] active:cursor-grabbing ${openCount > 0 ? "follow-up-alert-capsule" : "bg-gradient-to-r from-[#102A56] to-[#0A7166]"}`}
        >
          {openCount > 0 && (
            <span className="absolute -right-0.5 -top-2 z-20 grid min-w-5 origin-bottom rounded-full border-2 border-white bg-rose-500 px-1 text-center text-[9px] font-black leading-[18px] text-white shadow-[0_4px_12px_rgba(225,29,72,.55)]">
              {openCount > 99 ? "99+" : openCount}
            </span>
          )}
          <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(103,232,249,0.45),transparent_58%)] opacity-70" />
          <ChevronLeft className="relative size-5 transition-transform duration-300 group-hover:-translate-x-0.5" aria-hidden="true" />
        </button>
      );
    }

    return (
      <button
        type="button"
        {...controlDrag.handlers}
        style={controlDrag.style}
        onClick={() => setMinimized(false)}
        aria-label={
          openCount > 0
            ? `Open daily follow-ups, ${openCount} remaining`
            : "Open daily follow-ups, all caught up"
        }
        onMouseEnter={() => {
          clearCollapseTimer();
        }}
        onMouseLeave={() => {
          setCapsuleVisible(false);
        }}
        data-floating-control="followUps"
        title="Drag vertically to reposition"
        className={`group fixed bottom-32 right-0 z-30 inline-flex h-11 touch-none cursor-grab items-center gap-2 rounded-l-full rounded-r-none border border-r-0 border-white/15 px-3 text-xs font-semibold text-white shadow-lg transition-all duration-300 hover:-translate-x-1.5 hover:pr-4 hover:shadow-[0_14px_38px_rgba(16,42,86,0.48)] active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 ${openCount > 0 ? "follow-up-alert-capsule" : "bg-gradient-to-r from-[#102A56] to-[#0A7166]"}`}
      >
        {openCount > 0 && (
          <span className="absolute -right-0.5 -top-2.5 z-20 grid min-w-5 origin-bottom rounded-full border-2 border-white bg-rose-500 px-1 text-center text-[9px] font-black leading-[18px] text-white shadow-[0_4px_12px_rgba(225,29,72,.55)] animate-[bounce_1.8s_ease-in-out_infinite]">
            {openCount > 99 ? "99+" : openCount}
          </span>
        )}
        <span className="absolute inset-y-0 left-0 w-16 -translate-x-20 skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-52" />
        {openCount > 0 ? (
          <CircleAlert className="relative size-3.5 text-amber-200 transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="relative size-3.5 text-emerald-200 transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
        )}
        <span className="relative">Follow-ups</span>
        <GripVertical className="size-3 text-white/55" aria-hidden="true" />
        <span className="relative grid min-w-5 place-items-center rounded-full bg-white/15 px-1 py-0.5 text-[9px] tabular-nums transition-transform duration-300 group-hover:scale-110">
          {openCount > 0 ? openCount : "✓"}
        </span>
      </button>
    );
  }

  return panel;
}

function FollowUpGroup({
  title,
  count,
  icon: Icon,
  iconTone,
  linkTo,
  linkLabel,
  children,
}: {
  title: string;
  count: number;
  icon: typeof ClipboardCheck;
  iconTone: "amber" | "blue";
  linkTo: "/grn&invoicesupdated" | "/profit-loss";
  linkLabel: string;
  children: ReactNode;
}) {
  const iconTones = {
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
  };

  return (
    <section className="px-3 pb-1 pt-3">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-lg ${iconTones[iconTone]}`}
          >
            <Icon className="size-3.5" aria-hidden="true" />
          </span>
          <h3 className="truncate text-[11px] font-bold text-slate-800">{title}</h3>
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-slate-600">
            {count}
          </span>
        </div>
        <Button
          asChild
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 px-2 text-[10px]"
        >
          <Link to={linkTo}>
            {linkLabel}
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
        {children}
      </ul>
    </section>
  );
}

function FollowUpRow({
  item,
  currency,
  checked,
  disabled,
  onCheckedChange,
}: {
  item: FollowUpItem;
  currency: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <li
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 px-3 py-2.5 transition-colors ${
        checked ? "bg-emerald-50/60" : "bg-white hover:bg-slate-50"
      }`}
    >
      <Checkbox
        id={item.id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-label={`Mark ${item.title} follow-up ${checked ? "not done" : "done"}`}
        className="size-[18px] rounded-md data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600"
      />
      <label htmlFor={item.id} className="min-w-0 cursor-pointer">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className={`truncate text-xs font-bold ${
              checked ? "text-slate-500 line-through" : "text-slate-900"
            }`}
          >
            {item.title}
          </span>
          {item.attentionLabel && !checked && (
            <span className="shrink-0 rounded-full bg-rose-100 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-rose-700">
              {item.attentionLabel}
            </span>
          )}
          {checked && (
            <span className="shrink-0 text-[9px] font-semibold text-emerald-700">Followed up</span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.detail}</span>
      </label>
      <span className="whitespace-nowrap text-right text-[10px] font-semibold tabular-nums text-slate-800">
        {formatMoney(item.amount, currency)}
      </span>
    </li>
  );
}
