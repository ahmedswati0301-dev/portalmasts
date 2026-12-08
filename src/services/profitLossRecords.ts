import { round2, todayIso } from "@/services/calc";
import {
  deleteProfitLossRow,
  getProfitLossRow,
  listProfitLossInvoiceSourceRows,
  listProfitLossRows,
  saveProfitLossRow,
  updateProfitLossPaymentStatusRow,
} from "@/repositories/profitLossRepository";
import type { ProfitLossStore } from "@/services/storage/types";
import type {
  ProfitLossInvoiceSource,
  ProfitLossPaymentStatus,
  ProfitLossRecord,
  ProfitLossRecordDraft,
} from "@/types";
import {
  cachedSessionQuery,
  cachedSessionQueryForDay,
  clearSessionCache,
  updateSessionCacheForDay,
} from "@/services/storage/session-cache";

function roundPercentage(value: number) {
  return (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

const newlyAddedBadgeWindowMs = 7 * 24 * 60 * 60 * 1000;
const dayMilliseconds = 24 * 60 * 60 * 1000;

export type ProfitLossPaymentCategory = "paid" | "processing" | "overdue";

export function isProfitLossRecordNewlyAdded(newlyAddedAt: string | null, now = Date.now()) {
  const addedAt = Date.parse(newlyAddedAt ?? "");
  return Number.isFinite(addedAt) && addedAt <= now && now - addedAt <= newlyAddedBadgeWindowMs;
}

export function classifyProfitLossPaymentCategory(
  record: Pick<ProfitLossRecord, "paymentStatus" | "invoiceDate">,
  today = todayIso(),
): ProfitLossPaymentCategory {
  if (record.paymentStatus === "paid") return "paid";

  const todayTime = Date.parse(`${today}T00:00:00.000Z`);
  const invoiceTime = Date.parse(`${record.invoiceDate}T00:00:00.000Z`);
  const overdueCutoff = todayTime - 30 * dayMilliseconds;
  return Number.isFinite(invoiceTime) && invoiceTime <= overdueCutoff ? "overdue" : "processing";
}

export function calculateProfitLoss(invoiceAmount: number, costs: number[]) {
  const revenue = round2(invoiceAmount);
  const costSubtotal = round2(costs.reduce((sum, amount) => sum + round2(amount), 0));
  const costVat = round2(costSubtotal * 0.05);
  const totalCost = round2(costSubtotal + costVat);
  const profitLoss = round2(revenue - totalCost);
  const marginPercentage = revenue === 0 ? 0 : roundPercentage((profitLoss / revenue) * 100);
  return { costSubtotal, costVat, totalCost, profitLoss, marginPercentage };
}

function validateDraft(draft: ProfitLossRecordDraft) {
  if (!draft.customerName.trim()) throw new Error("Enter a customer name.");
  if (!draft.invoiceNumber.trim()) throw new Error("Enter an invoice number.");
  if (!draft.invoiceDate) throw new Error("Enter an invoice date.");
  if (!Number.isFinite(draft.invoiceAmount) || draft.invoiceAmount < 0) {
    throw new Error("Invoice amount must be a non-negative number.");
  }
  if (draft.costItems.some((item) => !Number.isFinite(item.amount) || item.amount < 0)) {
    throw new Error("Cost amounts must be non-negative numbers.");
  }
  if (draft.costItems.length === 0) {
    throw new Error("Enter at least one cost amount.");
  }
}

export async function listProfitLossRecords(): Promise<ProfitLossRecord[]> {
  return cachedSessionQueryForDay("profit-loss", "records-v2", () => listProfitLossRows());
}

export function summarizeProfitLossPaymentStatuses(
  records: ProfitLossRecord[],
  today = todayIso(),
) {
  const summary = { paid: 0, processing: 0, overdue: 0, total: records.length };

  for (const record of records) {
    summary[classifyProfitLossPaymentCategory(record, today)] += 1;
  }

  return summary;
}

export async function getProfitLossRecord(id: string): Promise<ProfitLossRecord | null> {
  return cachedSessionQuery("profit-loss-record", id, () => getProfitLossRow(id));
}

export async function listProfitLossInvoiceSources(): Promise<ProfitLossInvoiceSource[]> {
  return cachedSessionQuery("profit-loss", "invoice-sources", () =>
    listProfitLossInvoiceSourceRows(),
  );
}

export async function saveProfitLossRecord(
  draft: ProfitLossRecordDraft,
): Promise<ProfitLossRecord> {
  validateDraft(draft);
  const savedId = await saveProfitLossRow({
    ...draft,
    paymentStatus: draft.paymentStatus ?? "unpaid",
    invoiceAmount: round2(draft.invoiceAmount),
    costItems: draft.costItems.map((item) => ({ ...item, amount: round2(item.amount) })),
  });
  await clearSessionCache("profit-loss");
  await clearSessionCache("profit-loss-record");
  await clearSessionCache("financials");
  await clearSessionCache("tax-invoices");
  const saved = await getProfitLossRecord(savedId);
  if (!saved) throw new Error("The record was saved, but could not be loaded again.");
  await clearSessionCache("profit-loss");
  await clearSessionCache("profit-loss-record");
  await clearSessionCache("financials");
  await clearSessionCache("tax-invoices");
  return saved;
}

export async function updateProfitLossPaymentStatus(
  record: ProfitLossRecord,
  status: ProfitLossPaymentStatus,
): Promise<void> {
  await updateProfitLossPaymentStatusRow(record, status);
  await updateSessionCacheForDay<ProfitLossRecord[]>("profit-loss", "records-v2", (records) =>
    records.map((cachedRecord) =>
      cachedRecord.id === record.id ? { ...cachedRecord, paymentStatus: status } : cachedRecord,
    ),
  );
  await clearSessionCache("profit-loss-record");
}

export async function deleteProfitLossRecord(id: string): Promise<void> {
  await deleteProfitLossRow(id);
  await clearSessionCache("profit-loss");
  await clearSessionCache("profit-loss-record");
  await clearSessionCache("financials");
  await clearSessionCache("tax-invoices");
}

export const supabaseProfitLossStore: ProfitLossStore = {
  list: listProfitLossRecords,
  get: getProfitLossRecord,
  upsert: (record) =>
    saveProfitLossRecord({
      id: record.id,
      paymentStatus: record.paymentStatus,
      customerName: record.customerName,
      customerTrn: record.customerTrn,
      invoiceNumber: record.invoiceNumber,
      poNumber: record.poNumber,
      invoiceDate: record.invoiceDate,
      invoiceAmount: record.invoiceAmount,
      linkedInvoiceId: record.linkedInvoiceId,
      costItems: record.costItems.map(({ label, amount, sourceInvoiceItemId }) => ({
        label,
        amount,
        ...(sourceInvoiceItemId !== undefined ? { sourceInvoiceItemId } : {}),
      })),
    }),
  save: saveProfitLossRecord,
  updatePaymentStatus: updateProfitLossPaymentStatus,
  remove: deleteProfitLossRecord,
  listInvoiceSources: listProfitLossInvoiceSources,
};
