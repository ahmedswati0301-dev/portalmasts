import { lineAmount, round2 } from "@/services/calc";
import type { DocumentRecord, LineItem } from "@/types";
import type {
  CollectionStore,
  DocumentNumberSaveOptions,
} from "@/services/storage/types";
import {
  countInvoiceRows,
  deleteInvoiceRow,
  getInvoiceRows,
  listInvoiceRows,
  saveInvoiceRows,
  type InvoiceFilters,
  type InvoiceItemRow,
  type InvoiceRow,
} from "@/repositories/invoiceRepository";
import { cachedSessionQuery, clearSessionCache } from "@/services/storage/session-cache";

const numberValue = (value: number | string | null) => Number(value ?? 0);

export function mapInvoiceRow(row: InvoiceRow, items: InvoiceItemRow[]): DocumentRecord {
  const lineItems = items.map((item) => ({
    id: item.id,
    code: item.item_code ?? "",
    description: item.description,
    qty: numberValue(item.quantity),
    uom: item.uom,
    unitPrice: numberValue(item.unit_price),
    unitCost: item.unit_cost === null ? null : numberValue(item.unit_cost),
  }));
  const subtotal = round2(lineItems.reduce((sum, item) => sum + lineAmount(item), 0));

  return {
    id: row.id,
    type: "tax_invoice",
    number: row.invoice_number,
    date: row.invoice_date,
    dueDate: row.due_date ?? "",
    poNumber: row.reference ?? "",
    reference: row.po_reference ?? "",
    paymentTerms: row.payment_terms ?? "",
    validity: "",
    customer: {
      name: row.customer_name,
      address: row.customer_address,
      attention: row.customer_contact ?? "",
      trn: row.customer_trn ?? "",
      phone: row.customer_phone ?? "",
      email: row.customer_email ?? "",
    },
    deliveryLocation: "",
    items: lineItems,
    vatPercent: numberValue(row.vat_rate),
    currency: row.currency,
    notes: row.notes ?? "",
    costBeforeVat: numberValue(row.total_cost),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function invoicePayload(doc: DocumentRecord, options: DocumentNumberSaveOptions) {
  return {
    id: doc.id,
    invoice_number: doc.number,
    number_serial_manual: options.manualSerial ?? false,
    number_is_existing: options.isExisting ?? false,
    preserve_legacy_number: options.preserveLegacyNumber ?? false,
    date: doc.date,
    dueDate: doc.dueDate || null,
    reference: doc.reference || null,
    poNumber: doc.poNumber || null,
    paymentTerms: doc.paymentTerms || null,
    vatRate: doc.vatPercent,
    currency: doc.currency,
    customer: {
      name: doc.customer.name.trim(),
      address: doc.customer.address,
      trn: doc.customer.trn || null,
      contact: doc.customer.attention || null,
      phone: doc.customer.phone || null,
      email: doc.customer.email || null,
    },
    status: doc.status ?? "finalized",
    notes: doc.notes || null,
  };
}

export async function listInvoices(filters: InvoiceFilters = {}): Promise<DocumentRecord[]> {
  const search = filters.search?.trim().toLocaleLowerCase() ?? "";
  const cacheKey = JSON.stringify({ ...filters, search });
  return cachedSessionQuery("tax-invoices", cacheKey, async () => {
    const rows = await listInvoiceRows({ ...filters, search: search || undefined });
    const records = rows.map(({ invoice, items }) => mapInvoiceRow(invoice, items));
    return records;
  });
}

export function countInvoices(): Promise<number> {
  return countInvoiceRows();
}

export async function getInvoice(id: string): Promise<DocumentRecord | null> {
  return cachedSessionQuery("tax-invoice", id, async () => {
    const rows = await getInvoiceRows(id);
    return rows ? mapInvoiceRow(rows.invoice, rows.items) : null;
  });
}

export async function saveInvoice(
  doc: DocumentRecord,
  options: DocumentNumberSaveOptions = {},
): Promise<DocumentRecord> {
  if (!doc.number.trim()) throw new Error("Enter an invoice number before saving.");
  const items = doc.items.map((item: LineItem) => ({
    id: item.id || crypto.randomUUID(),
    code: item.code || null,
    description: item.description,
    qty: item.qty,
    unit: item.uom,
    price: item.unitPrice,
    unitCost: item.unitCost ?? null,
  }));
  const id = await saveInvoiceRows({
    p_invoice: invoicePayload(doc, options),
    p_items: items,
  });
  await clearSessionCache("tax-invoices");
  await clearSessionCache("tax-invoice");
  await clearSessionCache("profit-loss");
  await clearSessionCache("financials");
  const saved = await getInvoice(id);
  if (!saved) throw new Error("The invoice was saved, but could not be loaded again.");
  await clearSessionCache("tax-invoices");
  await clearSessionCache("tax-invoice");
  await clearSessionCache("profit-loss");
  await clearSessionCache("financials");
  return saved;
}

export async function deleteInvoice(id: string): Promise<void> {
  await deleteInvoiceRow(id);
  await clearSessionCache("tax-invoices");
  await clearSessionCache("tax-invoice");
  await clearSessionCache("profit-loss");
  await clearSessionCache("financials");
}

export const supabaseInvoiceStore: CollectionStore<DocumentRecord> = {
  list: () => listInvoices(),
  get: (id) => getInvoice(id),
  upsert: (invoice, options) => saveInvoice(invoice, options),
  remove: (id) => deleteInvoice(id),
};
