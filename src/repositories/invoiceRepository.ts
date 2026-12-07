import { assertInvoiceDatabaseOperationsEnabled, getSupabaseClient } from "@/lib/supabase";
import type { InvoiceStatus } from "@/types";
import type { Database } from "@/types/database";

export type InvoiceRow = Database["public"]["Tables"]["invoices"]["Row"];
export type InvoiceItemRow = Database["public"]["Tables"]["invoice_items"]["Row"];
export type InvoiceFilters = {
  search?: string;
  from?: string;
  to?: string;
  status?: InvoiceStatus;
};
export type InvoiceRows = {
  invoice: InvoiceRow;
  items: InvoiceItemRow[];
};
type SaveInvoiceArgs = Database["public"]["Functions"]["save_invoice"]["Args"];

function getEnabledClient() {
  assertInvoiceDatabaseOperationsEnabled();
  return getSupabaseClient();
}

async function requireSignedIn() {
  const { data, error } = await getEnabledClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in to Supabase to access tax invoices.");
}

async function loadItems(invoiceIds: string[]) {
  if (invoiceIds.length === 0) return [];
  const { data, error } = await getEnabledClient()
    .from("invoice_items")
    .select("*")
    .in("invoice_id", invoiceIds);
  if (error) throw error;
  return data;
}

export async function listInvoiceRows(filters: InvoiceFilters = {}): Promise<InvoiceRows[]> {
  await requireSignedIn();
  const records: InvoiceRows[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    let query = getEnabledClient()
      .from("invoices")
      .select("*")
      .is("deleted_at", null)
      .order("invoice_date", { ascending: false });
    if (filters.from) query = query.gte("invoice_date", filters.from);
    if (filters.to) query = query.lte("invoice_date", filters.to);
    if (filters.status) query = query.eq("status", filters.status);

    const { data: invoices, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;

    const items = await loadItems(invoices.map((invoice) => invoice.id));
    const grouped = new Map<string, InvoiceItemRow[]>();
    for (const item of items) {
      grouped.set(item.invoice_id, [...(grouped.get(item.invoice_id) ?? []), item]);
    }
    records.push(...invoices.map((invoice) => ({ invoice, items: grouped.get(invoice.id) ?? [] })));
    if (invoices.length < pageSize) break;
  }

  return records;
}

export async function countInvoiceRows(): Promise<number> {
  await requireSignedIn();
  const { count, error } = await getEnabledClient()
    .from("invoices")
    .select("id", { count: "exact", head: true })
    .is("deleted_at", null);
  if (error) throw error;
  if (count === null) throw new Error("Supabase did not return the invoice count.");
  return count;
}

export async function getInvoiceRows(id: string): Promise<InvoiceRows | null> {
  await requireSignedIn();
  const { data: invoice, error } = await getEnabledClient()
    .from("invoices")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!invoice) return null;
  return { invoice, items: await loadItems([invoice.id]) };
}

export async function saveInvoiceRows(args: SaveInvoiceArgs): Promise<string> {
  await requireSignedIn();
  const { data, error } = await getEnabledClient().rpc("save_invoice", args);
  if (error) throw error;
  return data;
}

export async function deleteInvoiceRow(id: string): Promise<void> {
  await requireSignedIn();
  const { error } = await getEnabledClient().rpc("delete_invoice", { p_invoice_id: id });
  if (error) throw error;
}
