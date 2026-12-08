import { documentTotals, round2 } from "@/services/calc";
import { listInvoices } from "@/services/invoiceService";
import { listProfitLossRecords } from "@/services/profitLossRecords";
import type { DocumentRecord, FinancialInvoice, ProfitLossRecord } from "@/types";
import { cachedSessionQuery } from "@/services/storage/session-cache";

export function combineFinancialEntries(
  invoices: DocumentRecord[],
  records: ProfitLossRecord[],
): FinancialInvoice[] {
  const finalizedInvoices = invoices.filter(
    (invoice) => invoice.type === "tax_invoice" && invoice.status === "finalized",
  );
  const invoiceEntries = finalizedInvoices.map((invoice) => {
    const totals = documentTotals(invoice);
    return {
      id: invoice.id,
      invoiceNo: invoice.number,
      date: invoice.date,
      customer: invoice.customer.name,
      invoiceAmount: totals.total,
      costBeforeVat: invoice.costBeforeVat,
      vatAmount: totals.vat,
      inputVatAmount: null,
      status: "finalized" as const,
      source: "tax_invoice" as const,
      profitLoss: round2(totals.subtotal - invoice.costBeforeVat),
    };
  });
  const standaloneRecords = records
    .filter((record) => record.linkedInvoiceId === null)
    .map((record) => ({
      id: record.id,
      invoiceNo: record.invoiceNumber,
      date: record.invoiceDate,
      customer: record.customerName,
      invoiceAmount: record.invoiceAmount,
      costBeforeVat: record.costSubtotal,
      vatAmount: null,
      inputVatAmount: record.costVat,
      status: "finalized" as const,
      source: "profit_loss_record" as const,
      profitLoss: record.profitLoss,
    }));

  return [...invoiceEntries, ...standaloneRecords].sort(
    (a, b) => b.date.localeCompare(a.date) || a.invoiceNo.localeCompare(b.invoiceNo),
  );
}

/** Combines finalized invoice PDFs with standalone internal P&L entries, without linked duplicates. */
export async function listFinancialEntries(): Promise<FinancialInvoice[]> {
  return cachedSessionQuery("financials", "combined-v2", async () => {
    const [invoices, records] = await Promise.all([
      listInvoices({ status: "finalized" }),
      listProfitLossRecords(),
    ]);
    return combineFinancialEntries(invoices, records);
  });
}
