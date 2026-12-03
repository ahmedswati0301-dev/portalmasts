import { documentTotals } from "@/services/calc";
import { listInvoices } from "@/services/invoiceService";
import type { FinancialInvoice } from "@/types";

/** Reporting rows are derived only from finalized Supabase tax invoices. */
export async function listProfitLossInvoices(): Promise<FinancialInvoice[]> {
  const invoices = await listInvoices({ status: "finalized" });
  return invoices.map((invoice) => ({
    id: invoice.id,
    invoiceNo: invoice.number,
    date: invoice.date,
    customer: invoice.customer.name,
    invoiceAmount: documentTotals(invoice).subtotal,
    costBeforeVat: invoice.costBeforeVat,
    vatAmount: documentTotals(invoice).vat,
    inputVatAmount: null,
    status: "finalized",
  }));
}
