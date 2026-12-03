import type { InvoiceStatus } from "./index";

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      invoices: {
        Row: {
          id: string;
          owner_user_id: string;
          invoice_number: string;
          invoice_date: string;
          due_date: string | null;
          customer_name: string;
          customer_address: string;
          customer_trn: string | null;
          customer_contact: string | null;
          customer_phone: string | null;
          customer_email: string | null;
          po_reference: string | null;
          reference: string | null;
          payment_terms: string | null;
          currency: string;
          subtotal: number;
          vat_rate: number;
          vat_amount: number;
          grand_total: number;
          total_cost: number;
          total_profit: number;
          status: InvoiceStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_user_id?: string;
          invoice_number: string;
          invoice_date: string;
          due_date?: string | null;
          customer_name: string;
          customer_address: string;
          customer_trn?: string | null;
          customer_contact?: string | null;
          customer_phone?: string | null;
          customer_email?: string | null;
          po_reference?: string | null;
          reference?: string | null;
          payment_terms?: string | null;
          currency?: string;
          subtotal: number;
          vat_rate: number;
          vat_amount: number;
          grand_total: number;
          total_cost?: number;
          total_profit: number;
          status?: InvoiceStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["invoices"]["Insert"]>;
        Relationships: [];
      };
      invoice_items: {
        Row: {
          id: string;
          invoice_id: string;
          item_code: string | null;
          description: string;
          quantity: number;
          uom: string;
          unit_price: number;
          unit_cost: number | null;
          vat_rate: number;
          line_total: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          invoice_id: string;
          item_code?: string | null;
          description: string;
          quantity: number;
          uom: string;
          unit_price: number;
          unit_cost?: number | null;
          vat_rate: number;
          line_total: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["invoice_items"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      save_invoice: {
        Args: { p_invoice: Json; p_items: Json };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
