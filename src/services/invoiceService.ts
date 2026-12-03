import { getSupabaseClient } from "@/lib/supabase";
import { documentTotals, lineAmount, round2 } from "@/services/calc";
import type { DocumentRecord, InvoiceStatus, LineItem } from "@/types";
import type { Database } from "@/types/database";
import type { CollectionStore } from "@/services/storage/types";

type InvoiceRow = Database["public"]["Tables"]["invoices"]["Row"];
type ItemRow = Database["public"]["Tables"]["invoice_items"]["Row"];
type InvoiceFilters = {
  search?: string;
  from?: string;
  to?: string;
  status?: InvoiceStatus;
};

const numberValue = (value: number | string | null) => Number(value ?? 0);

export function mapInvoiceRow(row: InvoiceRow, items: ItemRow[]): DocumentRecord {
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

async function requireSignedIn() {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in to Supabase to access tax invoices.");
}

async function loadItems(invoiceIds: string[]) {
  if (invoiceIds.length === 0) return [];
  const { data, error } = await getSupabaseClient()
    .from("invoice_items")
    .select("*")
    .in("invoice_id", invoiceIds)
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function listInvoices(filters: InvoiceFilters = {}): Promise<DocumentRecord[]> {
  await requireSignedIn();
  const records: DocumentRecord[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    let query = getSupabaseClient()
      .from("invoices")
      .select("*")
      .order("invoice_date", { ascending: false });
    if (filters.from) query = query.gte("invoice_date", filters.from);
    if (filters.to) query = query.lte("invoice_date", filters.to);
    if (filters.status) query = query.eq("status", filters.status);
    const { data: invoices, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    const items = await loadItems(invoices.map((invoice) => invoice.id));
    const grouped = new Map<string, ItemRow[]>();
    for (const item of items)
      grouped.set(item.invoice_id, [...(grouped.get(item.invoice_id) ?? []), item]);
    records.push(
      ...invoices.map((invoice) => mapInvoiceRow(invoice, grouped.get(invoice.id) ?? [])),
    );
    if (invoices.length < pageSize) break;
  }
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
  await requireSignedIn();
  const { data: invoice, error } = await getSupabaseClient()
    .from("invoices")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!invoice) return null;
  const items = await loadItems([invoice.id]);
  return mapInvoiceRow(invoice, items);
}

export async function saveInvoice(doc: DocumentRecord): Promise<DocumentRecord> {
  await requireSignedIn();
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
  const { data: id, error } = await getSupabaseClient().rpc("save_invoice", {
    p_invoice: invoicePayload(doc),
    p_items: items,
  });
  if (error) {
    if (error.code === "23505") throw new Error("That invoice number is already in use.");
    throw error;
  }
  const saved = await getInvoice(id);
  if (!saved) throw new Error("The invoice was saved, but could not be loaded again.");
  return saved;
}

export async function deleteInvoice(id: string): Promise<void> {
  await requireSignedIn();
  const { error } = await getSupabaseClient().from("invoices").delete().eq("id", id);
  if (error) throw error;
}

export const supabaseInvoiceStore: CollectionStore<DocumentRecord> = {
  list: () => listInvoices(),
  get: (id) => getInvoice(id),
  upsert: (invoice) => saveInvoice(invoice),
  remove: (id) => deleteInvoice(id),
};
