import { documentTotals, lineAmount, round2 } from "@/services/calc";
import type { DocumentRecord, LineItem } from "@/types";
import type { CollectionStore } from "@/services/storage/types";
import {
  deleteInvoiceRow,
  getInvoiceRows,
  listInvoiceRows,
  saveInvoiceRows,
  type InvoiceFilters,
  type InvoiceItemRow,
  type InvoiceRow,
} from "@/repositories/invoiceRepository";

const numberValue = (value: number | string | null) => Number(value ?? 0);

export function mapInvoiceRow(row: InvoiceRow, items: InvoiceItemRow[]): DocumentRecord {
  return {
    id: row.id,
    type: "tax_invoice",
    number: row.invoice_number,
    date: row.invoice_date,
    dueDate: row.due_date ?? "",
    poNumber: row.po_reference ?? "",
    reference: row.reference ?? "",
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
    items: items.map((item) => ({
      id: item.id,
      code: item.item_code ?? "",
      description: item.description,
      qty: numberValue(item.quantity),
      uom: item.uom,
      unitPrice: numberValue(item.unit_price),
      unitCost: item.unit_cost === null ? null : numberValue(item.unit_cost),
    })),
    vatPercent: numberValue(row.vat_rate),
    currency: row.currency,
    notes: row.notes ?? "",
    costBeforeVat: numberValue(row.total_cost),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function totalCostFor(doc: DocumentRecord) {
  if (doc.items.every((item) => item.unitCost !== null && item.unitCost !== undefined)) {
    return round2(doc.items.reduce((sum, item) => sum + item.qty * (item.unitCost ?? 0), 0));
  }
  const knownItemCost = round2(
    doc.items.reduce((sum, item) => sum + item.qty * (item.unitCost ?? 0), 0),
  );
  return doc.costBeforeVat > 0 ? doc.costBeforeVat : knownItemCost;
}

function invoicePayload(doc: DocumentRecord) {
  const totals = documentTotals(doc);
  const totalCost = totalCostFor(doc);
  return {
    id: doc.id,
    invoice_number: doc.number.trim(),
    invoice_date: doc.date,
    due_date: doc.dueDate || null,
    customer_name: doc.customer.name.trim(),
    customer_address: doc.customer.address,
    customer_trn: doc.customer.trn || null,
    customer_contact: doc.customer.attention || null,
    customer_phone: doc.customer.phone || null,
    customer_email: doc.customer.email || null,
    po_reference: doc.poNumber || null,
    reference: doc.reference || null,
    payment_terms: doc.paymentTerms || null,
    currency: doc.currency || "AED",
    subtotal: totals.subtotal,
    vat_rate: doc.vatPercent,
    vat_amount: totals.vat,
    grand_total: totals.total,
    total_cost: totalCost,
    total_profit: round2(totals.subtotal - totalCost),
    status: doc.status ?? "finalized",
    notes: doc.notes || null,
  };
}

export async function listInvoices(filters: InvoiceFilters = {}): Promise<DocumentRecord[]> {
  const rows = await listInvoiceRows(filters);
  const records = rows.map(({ invoice, items }) => mapInvoiceRow(invoice, items));
  const search = filters.search?.trim().toLocaleLowerCase();
  return search
    ? records.filter(
        (invoice) =>
          invoice.number.toLocaleLowerCase().includes(search) ||
          invoice.customer.name.toLocaleLowerCase().includes(search),
      )
    : records;
}

export async function getInvoice(id: string): Promise<DocumentRecord | null> {
  const rows = await getInvoiceRows(id);
  return rows ? mapInvoiceRow(rows.invoice, rows.items) : null;
}

export async function saveInvoice(doc: DocumentRecord): Promise<DocumentRecord> {
  if (!doc.number.trim()) throw new Error("Enter an invoice number before saving.");
  const items = doc.items.map((item: LineItem) => ({
    id: item.id || crypto.randomUUID(),
    item_code: item.code || null,
    description: item.description,
    quantity: item.qty,
    uom: item.uom,
    unit_price: item.unitPrice,
    unit_cost: item.unitCost ?? null,
    vat_rate: doc.vatPercent,
    line_total: lineAmount(item),
  }));
  let id: string;
  try {
    id = await saveInvoiceRows({
      p_invoice: invoicePayload(doc),
      p_items: items,
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      throw new Error("That invoice number is already in use.");
    }
    throw error;
  }
  const saved = await getInvoice(id);
  if (!saved) throw new Error("The invoice was saved, but could not be loaded again.");
  return saved;
}

export async function deleteInvoice(id: string): Promise<void> {
  await deleteInvoiceRow(id);
}

export const supabaseInvoiceStore: CollectionStore<DocumentRecord> = {
  list: () => listInvoices(),
  get: (id) => getInvoice(id),
  upsert: (invoice) => saveInvoice(invoice),
  remove: (id) => deleteInvoice(id),
};
