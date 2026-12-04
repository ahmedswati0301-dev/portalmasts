import type { DocumentRecord, LineItem } from "@/types";
import type { ExtractedFields } from "./types";

/** Copies extracted values onto a document. Anything not found leaves the form as it was. */
export function applyExtraction(
  doc: DocumentRecord,
  f: ExtractedFields,
  options: { keepNumber: boolean },
): DocumentRecord {
  const items: LineItem[] = f.items.map((item) => ({
    id: crypto.randomUUID(),
    code: item.code,
    description: item.description,
    qty: item.qty,
    unitPrice: item.unitPrice,
    uom: item.uom || "Nos",
    ...(doc.type === "tax_invoice" ? { unitCost: null } : {}),
  }));
  const dueDate = f.dueDate || doc.dueDate;
  return {
    ...doc,
    number: !options.keepNumber && f.number ? f.number : doc.number,
    date: f.date || doc.date,
    ...(doc.type === "tax_invoice" && dueDate ? { dueDate } : {}),
    poNumber: f.poNumber || doc.poNumber,
    reference: f.reference || doc.reference,
    paymentTerms: f.paymentTerms || doc.paymentTerms,
    validity: doc.type === "quotation" ? f.validity || doc.validity : doc.validity,
    deliveryLocation: f.deliveryLocation || doc.deliveryLocation,
    notes: f.notes || doc.notes,
    vatPercent: doc.type !== "delivery_note" && f.vatPercent ? f.vatPercent : doc.vatPercent,
    customer: {
      name: f.customerName || doc.customer.name,
      address: f.customerAddress || doc.customer.address,
      attention: f.customerAttention || doc.customer.attention,
      trn: f.customerTrn || doc.customer.trn,
      phone: f.customerPhone || doc.customer.phone,
      email: f.customerEmail || doc.customer.email,
    },
    items: items.length ? items : doc.items,
  };
}
