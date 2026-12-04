import { afterEach, describe, expect, it, vi } from "vitest";
import { listInvoices, mapInvoiceRow } from "@/services/invoiceService";
import type { Database } from "@/types/database";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Supabase invoice mapping", () => {
  it("round-trips persisted invoice fields and internal item costs", () => {
    const invoice: Database["public"]["Tables"]["invoices"]["Row"] = {
      id: "c4e047ed-2df8-4370-8d75-9b2b15efdb3c",
      owner_id: "b5e8e976-c4c7-49b0-a6e8-56625fda8e7c",
      company_id: "d42c24df-58a8-4d55-ae16-35b953e7b6f0",
      invoice_number: "INV-00012",
      invoice_date: "2026-12-01",
      due_date: null,
      customer_name: "Customer LLC",
      customer_address: "Dubai",
      customer_trn: "TRN-1",
      customer_contact: "Contact person",
      customer_phone: "+971500000000",
      customer_email: "buyer@example.com",
      po_reference: "REF-1",
      reference: "PO-2",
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
      deleted_at: null,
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
    };

    expect(mapInvoiceRow(invoice, [item])).toMatchObject({
      number: "INV-00012",
      poNumber: "PO-2",
      reference: "REF-1",
      paymentTerms: "30 days",
      currency: "AED",
      vatPercent: 5,
      customer: {
        attention: "Contact person",
        phone: "+971500000000",
        email: "buyer@example.com",
      },
      dueDate: "",
      costBeforeVat: 60,
      status: "finalized",
      items: [{ unitCost: null, unitPrice: 50, qty: 2 }],
    });
  });

  describe("invoice database operation gate", () => {
    it("does not make Supabase requests before invoice schema and RLS approval", async () => {
      vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "false");
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      await expect(listInvoices()).rejects.toThrow("disabled until the company-based schema");
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
