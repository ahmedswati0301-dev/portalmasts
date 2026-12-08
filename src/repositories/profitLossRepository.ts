import { getMyAccess } from "@/services/auth";
import { getSupabaseClient } from "@/lib/supabase";
import type { Json } from "@/types/database";
import type {
  ProfitLossCostItem,
  ProfitLossInvoiceSource,
  ProfitLossPaymentStatus,
  ProfitLossRecord,
  ProfitLossRecordDraft,
} from "@/types";
import type { Database } from "@/types/database";

type ProfitLossRow = Database["public"]["Tables"]["profit_loss_records"]["Row"];
type ProfitLossCostRow = Database["public"]["Tables"]["profit_loss_cost_items"]["Row"];

async function requireApprovedMember() {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in to Supabase to access Profit & Loss records.");

  const access = await getMyAccess();
  if (access?.approvalStatus !== "approved" || !access.companyId) {
    throw new Error("An approved company membership is required to access Profit & Loss records.");
  }
}

function mapRecord(row: ProfitLossRow, costs: ProfitLossCostRow[]): ProfitLossRecord {
  return {
    id: row.id,
    paymentStatus: row.payment_status,
    customerName: row.customer_name,
    customerTrn: row.customer_trn,
    invoiceNumber: row.invoice_number,
    poNumber: row.po_number,
    invoiceDate: row.invoice_date,
    invoiceAmount: Number(row.invoice_amount),
    linkedInvoiceId: row.linked_invoice_id,
    costItems: costs.map(mapCostItem),
    costSubtotal: Number(row.cost_subtotal),
    costVat: Number(row.cost_vat),
    totalCost: Number(row.total_cost),
    profitLoss: Number(row.profit_loss),
    marginPercentage: Number(row.margin_percentage),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    newlyAddedAt: row.newly_added_at,
  };
}

function mapCostItem(row: ProfitLossCostRow): ProfitLossCostItem {
  return {
    id: row.id,
    label: row.label,
    amount: Number(row.amount),
    lineNumber: row.line_number,
    sourceInvoiceItemId: row.source_invoice_item_id,
  };
}

async function loadCostItems(recordIds: string[]) {
  if (recordIds.length === 0) return [];
  const rows: ProfitLossCostRow[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabaseClient()
      .from("profit_loss_cost_items")
      .select("*")
      .in("record_id", recordIds)
      .order("record_id")
      .order("line_number")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

export async function listProfitLossRows(): Promise<ProfitLossRecord[]> {
  await requireApprovedMember();
  const records: ProfitLossRecord[] = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabaseClient()
      .from("profit_loss_records")
      .select("*")
      .order("invoice_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;

    const costs = await loadCostItems(data.map((record) => record.id));
    const grouped = new Map<string, ProfitLossCostRow[]>();
    for (const cost of costs) {
      grouped.set(cost.record_id, [...(grouped.get(cost.record_id) ?? []), cost]);
    }
    records.push(...data.map((record) => mapRecord(record, grouped.get(record.id) ?? [])));
    if (data.length < pageSize) break;
  }

  return records;
}

export async function getProfitLossRow(id: string): Promise<ProfitLossRecord | null> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("profit_loss_records")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const costs = await loadCostItems([id]);
  return mapRecord(data, costs);
}

export async function listProfitLossInvoiceSourceRows(): Promise<ProfitLossInvoiceSource[]> {
  await requireApprovedMember();
  const sources: ProfitLossInvoiceSource[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabaseClient().rpc("list_profit_loss_invoice_sources", {
      p_limit: pageSize,
      p_offset: offset,
    });
    if (error) throw error;
    sources.push(
      ...data.map((row) => ({
        id: row.id,
        customerName: row.customer_name,
        customerTrn: row.customer_trn ?? "",
        invoiceNumber: row.invoice_number,
        poNumber: row.po_number ?? "",
        invoiceDate: row.invoice_date,
        invoiceAmount: Number(row.invoice_amount),
        linkedRecordId: row.linked_record_id,
      })),
    );
    if (data.length < pageSize) break;
  }
  return sources;
}

export async function saveProfitLossRow(draft: ProfitLossRecordDraft): Promise<string> {
  await requireApprovedMember();
  const record: Json = {
    ...(draft.id ? { id: draft.id } : {}),
    payment_status: draft.paymentStatus ?? "unpaid",
    customer_name: draft.customerName.trim(),
    customer_trn: draft.customerTrn.trim(),
    invoice_number: draft.invoiceNumber.trim(),
    po_number: draft.poNumber.trim(),
    invoice_date: draft.invoiceDate,
    invoice_amount: draft.invoiceAmount,
    linked_invoice_id: draft.linkedInvoiceId,
  };
  const costItems: Json = draft.costItems.map((item, index) => ({
    label: item.label.trim() || `Cost ${index + 1}`,
    amount: item.amount,
    source_invoice_item_id: item.sourceInvoiceItemId ?? null,
  }));
  const { data, error } = await getSupabaseClient().rpc("save_profit_loss_record", {
    p_record: record,
    p_cost_items: costItems,
  });
  if (error) {
    if (error.code === "23505") {
      throw new Error(
        "A Profit & Loss record already exists for this invoice number or linked invoice.",
      );
    }
    throw error;
  }
  return data;
}

export async function updateProfitLossPaymentStatusRow(
  record: ProfitLossRecord,
  status: ProfitLossPaymentStatus,
): Promise<void> {
  await saveProfitLossRow({
    id: record.id,
    paymentStatus: status,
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
  });
}

export async function deleteProfitLossRow(id: string): Promise<void> {
  await requireApprovedMember();
  const { error } = await getSupabaseClient().from("profit_loss_records").delete().eq("id", id);
  if (error) throw error;
}
