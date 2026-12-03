import { describe, expect, it } from "vitest";
import { mapInvoiceRow } from "@/services/invoiceService";
import type { Database } from "@/types/database";

describe("Supabase invoice mapping", () => {
  it("preserves separate invoice references, customer contact details, and legacy aggregate costs", () => {
    const invoice: Database["public"]["Tables"]["invoices"]["Row"] = {
      id: "c4e047ed-2df8-4370-8d75-9b2b15efdb3c",
      owner_user_id: "8a8ca730-89d1-4b9e-953c-f9d372b31045",
      invoice_number: "INV-001",
      invoice_date: "2026-12-01",
      due_date: null,
      customer_name: "Customer LLC",
      customer_address: "Dubai",
      customer_trn: "TRN-1",
      customer_contact: "Contact person",
      customer_phone: "+971500000000",
      customer_email: "buyer@example.com",
      po_reference: "PO-1",
      reference: "REF-1",
      payment_terms: "30 days",
      currency: "AED",
      subtotal: 100,
      vat_rate: 5,
      vat_amount: 5,
      grand_total: 105,
      total_cost: 60,
      total_profit: 40,
      status: "finalized",
      notes: "Terms",
      created_at: "2026-12-01T10:00:00.000Z",
      updated_at: "2026-12-01T10:00:00.000Z",
    };
    const item: Database["public"]["Tables"]["invoice_items"]["Row"] = {
      id: "abf4b474-54e6-412a-9b2e-fad8ec88c634",
      invoice_id: invoice.id,
      item_code: "A1",
      description: "Part",
      quantity: 2,
      uom: "Nos",
      unit_price: 50,
      unit_cost: null,
      vat_rate: 5,
      line_total: 100,
      created_at: "2026-12-01T10:00:00.000Z",
    };

    expect(mapInvoiceRow(invoice, [item])).toMatchObject({
      number: "INV-001",
      poNumber: "PO-1",
      reference: "REF-1",
      customer: { attention: "Contact person", phone: "+971500000000" },
      dueDate: "",
      costBeforeVat: 60,
      status: "finalized",
      items: [{ unitCost: null, unitPrice: 50, qty: 2 }],
    });
  });
});
