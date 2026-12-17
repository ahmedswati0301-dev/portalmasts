import { storage } from "@/services/storage";
import { documentTotals } from "@/services/calc";
import type {
  DocumentRecord,
  LineItem,
  PurchaseOrderData,
  SavedPurchaseOrder,
} from "@/types";

export const PURCHASE_ORDER_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";
export const PURCHASE_ORDER_MAX_BYTES = 10 * 1024 * 1024;

export async function hashFile(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function findSavedPurchaseOrder(fileHash: string) {
  const records = await storage.purchaseOrders.list();
  return records.find(
    (record) =>
      record &&
      typeof record === "object" &&
      record.source &&
      record.source.file_hash === fileHash &&
      record.data &&
      typeof record.data === "object",
  ) ?? null;
}

export async function savePurchaseOrder(
  record: Omit<SavedPurchaseOrder, "id" | "created_at">,
): Promise<SavedPurchaseOrder> {
  const existing = await findSavedPurchaseOrder(record.source.file_hash);
  if (existing) return existing;
  const saved: SavedPurchaseOrder = {
    ...record,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  return storage.purchaseOrders.upsert(saved);
}

export function mapPurchaseOrderToDocument(
  doc: DocumentRecord,
  data: PurchaseOrderData,
): DocumentRecord {
  const items: LineItem[] = data.items.map((item) => ({
    id: crypto.randomUUID(),
    code: item.item_code ?? "",
    description: [item.description, item.details].filter(Boolean).join(" - "),
    qty: item.quantity ?? 1,
    uom: item.unit ?? "Nos",
    unitPrice: doc.type === "delivery_note" ? 0 : item.unit_price ?? 0,
    ...(doc.type === "tax_invoice" ? { unitCost: null } : {}),
  }));

  const poDate =
    data.po_date && /^\d{4}-\d{2}-\d{2}$/.test(data.po_date) ? data.po_date : doc.date;
  const deliveryLocation =
    doc.type === "delivery_note" ? data.delivery_address || doc.deliveryLocation : doc.deliveryLocation;

  return {
    ...doc,
    date: poDate,
    poNumber: data.po_number ?? doc.poNumber,
    reference: data.reference ?? data.quotation_ref ?? doc.reference,
    paymentTerms: doc.type === "delivery_note"
      ? doc.paymentTerms
      : data.payment_terms ?? doc.paymentTerms,
    deliveryLocation,
    currency: data.currency ?? doc.currency,
    vatPercent: doc.type === "delivery_note"
      ? doc.vatPercent
      : data.vat_rate ?? doc.vatPercent,
    validity: doc.type === "quotation"
      ? doc.validity
      : doc.validity,
    customer: {
      name: data.customer.company_name ?? doc.customer.name,
      address: data.customer.address ?? doc.customer.address,
      attention: data.customer.contact_person ?? doc.customer.attention,
      trn: doc.type === "delivery_note" ? doc.customer.trn : data.customer.trn ?? doc.customer.trn,
      phone: data.customer.phone ?? doc.customer.phone,
      email: data.customer.email ?? doc.customer.email,
    },
    items: items.length ? items : doc.items,
    notes: data.notes ? `${doc.notes}${doc.notes && data.notes ? "\n" : ""}${data.notes}` : doc.notes,
  };
}

export function purchaseOrderPrintedTotalWarning(
  doc: DocumentRecord,
  data: PurchaseOrderData,
): string | null {
  const printed = data.grand_total;
  if (printed === null) return null;
  const calculated = documentTotals(doc).total;
  return Math.abs(printed - calculated) > 0.01
    ? `The PO shows a printed total of ${printed.toFixed(2)}, but this document calculates ${calculated.toFixed(2)}.`
    : null;
}
