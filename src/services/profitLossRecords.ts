import { round2 } from "@/services/calc";
import {
  deleteProfitLossRow,
  getProfitLossRow,
  listProfitLossInvoiceSourceRows,
  listProfitLossRows,
  saveProfitLossRow,
} from "@/repositories/profitLossRepository";
import type { ProfitLossStore } from "@/services/storage/types";
import type { ProfitLossInvoiceSource, ProfitLossRecord, ProfitLossRecordDraft } from "@/types";
import { cachedSessionQuery, clearSessionCache } from "@/services/storage/session-cache";

function roundPercentage(value: number) {
  return (Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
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
  return cachedSessionQuery("profit-loss", "records", () => listProfitLossRows());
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
  remove: deleteProfitLossRecord,
  listInvoiceSources: listProfitLossInvoiceSources,
};
