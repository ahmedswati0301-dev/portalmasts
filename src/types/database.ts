/**
 * Invoice table shapes follow the columns supplied for the standalone Supabase project.
 * Other client-side table shapes remain provisional and need reconciliation against its schema.
 */
import type {
  GrnDeliveryStatus,
  GrnInvoiceSubmissionStatus,
  GrnPaymentStatus,
  GrnStatus,
  InvoiceStatus,
} from "./index";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      invoices: {
        Row: {
          id: string;
          owner_id: string;
          company_id: string;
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
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          company_id?: string;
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
          subtotal?: number;
          vat_rate?: number;
          vat_amount: number;
          grand_total: number;
          total_cost?: number;
          total_profit: number;
          status?: InvoiceStatus;
          notes?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["invoices"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "invoices_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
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
          vat_rate?: number;
          line_total?: number;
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
      profit_loss_records: {
        Row: {
          id: string;
          company_id: string;
          payment_status: "paid" | "unpaid" | "processing";
          linked_invoice_id: string | null;
          customer_name: string;
          customer_trn: string;
          invoice_number: string;
          po_number: string;
          invoice_date: string;
          invoice_amount: number;
          cost_subtotal: number;
          cost_vat: number;
          total_cost: number;
          profit_loss: number;
          margin_percentage: number;
          created_at: string;
          updated_at: string;
          newly_added_at: string | null;
        };
        Insert: {
          id?: string;
          company_id?: string;
          payment_status?: "paid" | "unpaid" | "processing";
          linked_invoice_id?: string | null;
          customer_name: string;
          customer_trn?: string;
          invoice_number: string;
          po_number?: string;
          invoice_date: string;
          invoice_amount: number;
          cost_subtotal?: number;
          cost_vat?: number;
          total_cost?: number;
          profit_loss?: number;
          margin_percentage?: number;
          created_at?: string;
          updated_at?: string;
          newly_added_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["profit_loss_records"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "profit_loss_records_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profit_loss_records_linked_invoice_id_fkey";
            columns: ["linked_invoice_id"];
            isOneToOne: true;
            referencedRelation: "invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      profit_loss_cost_items: {
        Row: {
          id: string;
          record_id: string;
          label: string;
          amount: number;
          line_number: number;
          source_invoice_item_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          record_id: string;
          label: string;
          amount: number;
          line_number: number;
          source_invoice_item_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profit_loss_cost_items"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "profit_loss_cost_items_record_id_fkey";
            columns: ["record_id"];
            isOneToOne: false;
            referencedRelation: "profit_loss_records";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string;
          approval_status: "pending" | "approved" | "rejected" | "suspended";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name?: string;
          approval_status?: "pending" | "approved" | "rejected" | "suspended";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      document_studio_profiles: {
        Row: {
          id: string;
          email: string;
          display_name: string;
          approval_status: "pending" | "approved" | "rejected" | "suspended";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          display_name?: string;
          approval_status?: "pending" | "approved" | "rejected" | "suspended";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["document_studio_profiles"]["Insert"]>;
        Relationships: [];
      };
      companies: {
        Row: { id: string; name: string; is_default: boolean; created_at: string };
        Insert: { id?: string; name: string; is_default?: boolean; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["companies"]["Insert"]>;
        Relationships: [];
      };
      company_members: {
        Row: {
          company_id: string;
          user_id: string;
          role: "admin" | "member";
          created_at: string;
        };
        Insert: {
          company_id: string;
          user_id: string;
          role?: "admin" | "member";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["company_members"]["Insert"]>;
        Relationships: [];
      };
      grn_invoice_records: {
        Row: {
          id: string;
          company_id: string;
          po_number: string;
          po_value: number;
          delivery_status: GrnDeliveryStatus;
          grn_status: GrnStatus;
          grn_number: string;
          invoice_submission: GrnInvoiceSubmissionStatus;
          invoice_number: string;
          invoice_date: string | null;
          payment_status: GrnPaymentStatus;
          expected_payment_date: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string;
          po_number: string;
          po_value: number;
          delivery_status?: GrnDeliveryStatus;
          grn_status?: GrnStatus;
          grn_number?: string;
          invoice_submission?: GrnInvoiceSubmissionStatus;
          invoice_number?: string;
          invoice_date?: string | null;
          payment_status?: GrnPaymentStatus;
          expected_payment_date?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["grn_invoice_records"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "grn_invoice_records_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "grn_invoice_records_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "grn_invoice_records_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_tasks: {
        Row: {
          id: string;
          company_id: string;
          title: string;
          description: string;
          task_date: string;
          due_date: string | null;
          priority: "low" | "normal" | "high" | "urgent";
          status: "todo" | "in_progress" | "done";
          assigned_to: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string;
          title: string;
          description?: string;
          task_date?: string;
          due_date?: string | null;
          priority?: "low" | "normal" | "high" | "urgent";
          status?: "todo" | "in_progress" | "done";
          assigned_to?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_tasks"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "daily_tasks_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_tasks_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_tasks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_task_notifications: {
        Row: {
          id: string;
          company_id: string;
          recipient_id: string;
          task_id: string | null;
          task_title: string;
          task_date: string;
          created_by: string | null;
          created_by_name: string;
          created_at: string;
          read_at: string | null;
        };
        Insert: {
          id?: string;
          company_id: string;
          recipient_id: string;
          task_id?: string | null;
          task_title: string;
          task_date: string;
          created_by?: string | null;
          created_by_name: string;
          created_at?: string;
          read_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["daily_task_notifications"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "daily_task_notifications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_task_notifications_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_task_notifications_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "daily_tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_task_notifications_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_task_sheets: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          position: number;
          row_count: number;
          column_count: number;
          cells: Json;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id?: string;
          name?: string;
          position?: number;
          row_count?: number;
          column_count?: number;
          cells?: Json;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_task_sheets"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "daily_task_sheets_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_task_sheets_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "daily_task_sheets_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "document_studio_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_my_access: {
        Args: Record<string, never>;
        Returns: Array<{
          approval_status: "pending" | "approved" | "rejected" | "suspended";
          member_role: "admin" | "member" | null;
          company_id: string | null;
        }>;
      };
      get_company_users: {
        Args: Record<string, never>;
        Returns: Array<{
          id: string;
          email: string;
          display_name: string;
          approval_status: "pending" | "approved" | "rejected" | "suspended";
          role: "admin" | "member" | null;
          created_at: string;
        }>;
      };
      admin_manage_user: {
        Args: {
          p_user_id: string;
          p_action: "approve" | "reject" | "suspend" | "reactivate" | "set_role";
          p_role?: "admin" | "member" | null;
        };
        Returns: undefined;
      };
      save_invoice: {
        Args: { p_invoice: Json; p_items: Json };
        Returns: string;
      };
      reserve_document_number: {
        Args: {
          p_doc_type: "tax_invoice" | "quotation" | "delivery_note";
          p_document_id: string;
          p_document_date: string;
          p_serial_number: number;
          p_manual_serial: boolean;
          p_is_existing: boolean;
        };
        Returns: string;
      };
      delete_invoice: {
        Args: { p_invoice_id: string };
        Returns: undefined;
      };
      peek_next_serial: {
        Args: { p_prefix: string; p_padding_width?: number };
        Returns: string;
      };
      save_profit_loss_record: {
        Args: { p_record: Json; p_cost_items: Json };
        Returns: string;
      };
      update_profit_loss_payment_status: {
        Args: {
          p_record_id: string;
          p_payment_status: "paid" | "unpaid" | "processing";
        };
        Returns: undefined;
      };
      list_profit_loss_invoice_sources: {
        Args: { p_limit: number; p_offset: number };
        Returns: Array<{
          id: string;
          customer_name: string;
          customer_trn: string;
          invoice_number: string;
          po_number: string | null;
          invoice_date: string;
          invoice_amount: number;
          linked_record_id: string | null;
        }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
