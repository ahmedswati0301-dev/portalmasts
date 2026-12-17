import { requireApprovedMember } from "@/repositories/companyAccessRepository";
import { getSupabaseClient } from "@/lib/supabase";
import {
  enforceGrnInvoiceWorkflow,
  expectedPaymentDateFromInvoiceDate,
} from "@/services/grn-invoice-tracker";
import type { CollectionStore, SingletonStore } from "@/services/storage/types";
import type { GrnInvoiceRecord } from "@/types";
import type { Database } from "@/types/database";

type GrnInvoiceRow = Database["public"]["Tables"]["grn_invoice_records"]["Row"];
type GrnInvoiceInsert = Database["public"]["Tables"]["grn_invoice_records"]["Insert"];
type SyncMarkers = Record<string, true>;
type LegacyGrnInvoiceStore = Pick<CollectionStore<GrnInvoiceRecord>, "list">;

const pageSize = 500;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizePoNumber(value: string) {
  return value.trim().toUpperCase();
}

export function prepareLegacyGrnInvoiceRecords(
  localRecords: GrnInvoiceRecord[],
  existingPoNumbers: string[],
): GrnInvoiceRecord[] {
  const existing = new Set(existingPoNumbers.map(normalizePoNumber));
  const pending = new Map<string, GrnInvoiceRecord>();

  for (const localRecord of localRecords) {
    const poNumber = normalizePoNumber(localRecord.poNumber);
    if (!poNumber) throw new Error("A locally saved PO is missing its PO number.");
    if (existing.has(poNumber)) continue;
    pending.set(
      poNumber,
      enforceGrnInvoiceWorkflow({
        ...localRecord,
        poNumber,
      }),
    );
  }

  return [...pending.values()];
}

function mapRecord(row: GrnInvoiceRow): GrnInvoiceRecord {
  const invoiceDate = row.invoice_date ?? "";
  return {
    id: row.id,
    poNumber: row.po_number,
    poValue: row.po_value,
    deliveryStatus: row.delivery_status,
    grnStatus: row.grn_status,
    grnNumber: row.grn_number,
    invoiceSubmission: row.invoice_submission,
    invoiceNumber: row.invoice_number,
    invoiceDate,
    paymentStatus: row.payment_status,
    expectedPaymentDate:
      row.expected_payment_date ?? expectedPaymentDateFromInvoiceDate(invoiceDate),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toInsert(record: GrnInvoiceRecord, companyId: string): GrnInvoiceInsert {
  const normalized = enforceGrnInvoiceWorkflow({
    ...record,
    poNumber: normalizePoNumber(record.poNumber),
  });
  if (!normalized.poNumber) throw new Error("Enter a PO number before saving.");

  return {
    company_id: companyId,
    po_number: normalized.poNumber,
    po_value: normalized.poValue,
    delivery_status: normalized.deliveryStatus,
    grn_status: normalized.grnStatus,
    grn_number: normalized.grnNumber,
    invoice_submission: normalized.invoiceSubmission,
    invoice_number: normalized.invoiceNumber,
    invoice_date: normalized.invoiceDate || null,
    payment_status: normalized.paymentStatus,
    expected_payment_date: normalized.expectedPaymentDate || null,
  };
}

function toLegacyInsert(record: GrnInvoiceRecord, companyId: string): GrnInvoiceInsert {
  return {
    ...toInsert(record, companyId),
    created_at: record.createdAt,
  };
}

async function listRows(companyId: string): Promise<GrnInvoiceRow[]> {
  const rows: GrnInvoiceRow[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabaseClient()
      .from("grn_invoice_records")
      .select("*")
      .eq("company_id", companyId)
      .order("po_number")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

async function ensureLegacyRecordsSynced(
  localStore: LegacyGrnInvoiceStore,
  syncMarkers: SingletonStore<SyncMarkers>,
): Promise<string> {
  const { companyId } = await requireApprovedMember("the GRN & Invoice tracker");
  const markers = await syncMarkers.read();
  if (markers[companyId]) return companyId;

  const [remoteRows, localRecords] = await Promise.all([listRows(companyId), localStore.list()]);
  const missingRecords = prepareLegacyGrnInvoiceRecords(
    localRecords,
    remoteRows.map((row) => row.po_number),
  );

  if (missingRecords.length) {
    const { error } = await getSupabaseClient()
      .from("grn_invoice_records")
      .upsert(
        missingRecords.map((record) => toLegacyInsert(record, companyId)),
        { onConflict: "company_id,po_number", ignoreDuplicates: true },
      );
    if (error) throw error;
  }

  await syncMarkers.write({ ...markers, [companyId]: true });
  return companyId;
}

export async function listGrnInvoiceRows(
  localStore: LegacyGrnInvoiceStore,
  syncMarkers: SingletonStore<SyncMarkers>,
): Promise<GrnInvoiceRecord[]> {
  const companyId = await ensureLegacyRecordsSynced(localStore, syncMarkers);
  return (await listRows(companyId)).map(mapRecord);
}

export async function getGrnInvoiceRow(
  id: string,
  localStore: LegacyGrnInvoiceStore,
  syncMarkers: SingletonStore<SyncMarkers>,
): Promise<GrnInvoiceRecord | null> {
  const companyId = await ensureLegacyRecordsSynced(localStore, syncMarkers);
  const { data, error } = await getSupabaseClient()
    .from("grn_invoice_records")
    .select("*")
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRecord(data) : null;
}

export async function saveGrnInvoiceRow(
  record: GrnInvoiceRecord,
  localStore: LegacyGrnInvoiceStore,
  syncMarkers: SingletonStore<SyncMarkers>,
): Promise<GrnInvoiceRecord> {
  const companyId = await ensureLegacyRecordsSynced(localStore, syncMarkers);
  const values = toInsert(record, companyId);
  const client = getSupabaseClient();
  const query = uuidPattern.test(record.id)
    ? client.from("grn_invoice_records").upsert({ ...values, id: record.id }, { onConflict: "id" })
    : client.from("grn_invoice_records").upsert(values, {
        onConflict: "company_id,po_number",
      });
  const { data, error } = await query.select("*").single();
  if (error) throw error;
  return mapRecord(data);
}

export async function deleteGrnInvoiceRow(
  id: string,
  localStore: LegacyGrnInvoiceStore,
  syncMarkers: SingletonStore<SyncMarkers>,
): Promise<void> {
  const companyId = await ensureLegacyRecordsSynced(localStore, syncMarkers);
  const { data, error } = await getSupabaseClient()
    .from("grn_invoice_records")
    .delete()
    .eq("company_id", companyId)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The PO record was not found or could not be deleted.");
}
