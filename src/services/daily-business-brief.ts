import { classifyProfitLossPaymentCategory } from "@/services/profitLossRecords";
import { currentGrnInvoiceStage } from "@/services/grn-invoice-tracker";
import type { GrnInvoiceRecord, ProfitLossRecord } from "@/types";

export function millisecondsUntilNextLocalMidnight(now = new Date()) {
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 50);
  return Math.max(50, nextMidnight.getTime() - now.getTime());
}

function oldestFirst(a: string, b: string) {
  const aTime = Date.parse(a);
  const bTime = Date.parse(b);
  if (!Number.isFinite(aTime)) return Number.isFinite(bTime) ? 1 : 0;
  if (!Number.isFinite(bTime)) return -1;
  return aTime - bTime;
}

export function getDailyBusinessFollowUps(
  grnRecords: GrnInvoiceRecord[],
  invoices: ProfitLossRecord[],
  today: string,
) {
  const pendingGrn = grnRecords
    .filter((record) => currentGrnInvoiceStage(record) === "Awaiting GRN")
    .sort((a, b) => oldestFirst(a.updatedAt, b.updatedAt));
  const pendingPayments = invoices
    .filter((record) => record.paymentStatus !== "paid")
    .sort((a, b) => {
      const aCategory = classifyProfitLossPaymentCategory(a, today);
      const bCategory = classifyProfitLossPaymentCategory(b, today);
      if (aCategory !== bCategory) return aCategory === "overdue" ? -1 : 1;
      return oldestFirst(a.invoiceDate, b.invoiceDate);
    });

  return {
    pendingGrn,
    pendingPayments,
    pendingGrnValue: pendingGrn.reduce((total, record) => total + record.poValue, 0),
    pendingPaymentValue: pendingPayments.reduce((total, record) => total + record.invoiceAmount, 0),
    overduePayments: pendingPayments.filter(
      (record) => classifyProfitLossPaymentCategory(record, today) === "overdue",
    ),
  };
}
