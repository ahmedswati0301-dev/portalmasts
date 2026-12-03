import type { DocumentRecord, LineItem } from "@/types";
import type { ExtractedFields } from "./types";

/** Copies extracted values onto a document. Anything not found leaves the form as it was. */
export function applyExtraction(doc: DocumentRecord, f: ExtractedFields, options: { keepNumber: boolean }): DocumentRecord {
  const items: LineItem[] = f.items.map((item) => ({
    id: crypto.randomUUID(),
    ...item,
    uom: item.uom || "Nos",
    ...(doc.type === "tax_invoice" ? { unitCost: null } : {}),
  }));
  return {
    ...doc,
    number: !options.keepNumber && f.number ? f.number : doc.number,
    date: f.date || doc.date,
    poNumber: f.poNumber || doc.poNumber,
    reference: f.reference || doc.reference,
    paymentTerms: f.paymentTerms || doc.paymentTerms,
    validity: doc.type === "quotation" ? f.validity || doc.validity : doc.validity,
    deliveryLocation: f.deliveryLocation || doc.deliveryLocation,
    notes: f.notes || doc.notes,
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
