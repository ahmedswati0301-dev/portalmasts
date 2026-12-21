export type DocType = "quotation" | "delivery_note" | "tax_invoice";
export type InvoiceStatus = "draft" | "finalized" | "cancelled";
export type DocumentTemplateStyle = "default" | "premium" | "premium-corporate";

export interface LineItem {
  id: string;
  code: string;
  description: string;
  qty: number;
  uom: string;
  unitPrice: number;
  /** Internal purchase cost; never rendered in customer-facing documents. */
  unitCost?: number | null;
}

export interface Party {
  name: string;
  address: string;
  attention: string;
  trn: string;
  phone: string;
  email: string;
}

export interface DocumentRecord {
  id: string;
  type: DocType;
  number: string;
  /** ISO date, yyyy-mm-dd */
  date: string;
  dueDate?: string;
  poNumber: string;
  reference: string;
  paymentTerms: string;
  /** Quotation only */
  validity: string;
  customer: Party;
  /** Delivery note only */
  deliveryLocation: string;
  items: LineItem[];
  vatPercent: number;
  currency: string;
  /** Terms & conditions / additional instructions, one per line */
  notes: string;
  /** Tax invoice only: internal cost used by Profit & Loss, never printed */
  costBeforeVat: number;
  status?: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseOrderData {
  po_number: string | null;
  po_date: string | null;
  reference: string | null;
  quotation_ref: string | null;
  project_id: string | null;
  currency: string | null;
  customer: {
    company_name: string | null;
    contact_person: string | null;
    address: string | null;
    email: string | null;
    phone: string | null;
    trn: string | null;
  };
  items: Array<{
    item_code: string | null;
    description: string | null;
    details: string | null;
    quantity: number | null;
    unit: string | null;
    unit_price: number | null;
    discount: number | null;
    vat_rate: number | null;
    amount: number | null;
  }>;
  discount: number | null;
  vat_rate: number | null;
  vat_amount: number | null;
  subtotal: number | null;
  grand_total: number | null;
  delivery_address: string | null;
  delivery_date: string | null;
  payment_terms: string | null;
  notes: string | null;
  page_count: number | null;
}

export interface SavedPurchaseOrder {
  id: string;
  created_at: string;
  model: string;
  source: {
    file_name: string;
    file_type: string;
    file_size: number;
    file_hash: string;
  };
  data: PurchaseOrderData;
}

export interface CompanySettings {
  documentTemplate?: DocumentTemplateStyle;
  name: string;
  nameArabic: string;
  /** Data URL (or bundled path) of the logo, or "" */
  logo: string;
  address: string;
  phone: string;
  email: string;
  trn: string;
  supplierNo: string;
  website: string;
  /** Printed under the signature on delivery notes */
  signatoryName: string;
  /** Data URLs (or bundled paths) of the signature and stamp images, or "" */
  signature: string;
  stamp: string;
  bank: BankDetails;
  vatPercent: number;
  currency: string;
  prefixes: Record<DocType, string>;
}

export interface BankDetails {
  bankName: string;
  accountType: string;
  accountName: string;
  currencySwift: string;
  accountNumber: string;
  iban: string;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: "Admin" | "Editor" | "Viewer";
}

export const DAILY_TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type DailyTaskStatus = (typeof DAILY_TASK_STATUSES)[number];

export const DAILY_TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type DailyTaskPriority = (typeof DAILY_TASK_PRIORITIES)[number];

export interface DailyTask {
  id: string;
  title: string;
  description: string;
  taskDate: string;
  dueDate: string | null;
  priority: DailyTaskPriority;
  status: DailyTaskStatus;
  assignedTo: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyTaskDraft {
  id?: string;
  title: string;
  description: string;
  taskDate: string;
  dueDate: string | null;
  priority: DailyTaskPriority;
  status: DailyTaskStatus;
  assignedTo: string | null;
}

export interface DailyTaskSheet {
  id: string;
  name: string;
  position: number;
  rowCount: number;
  columnCount: number;
  cells: Record<string, string>;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  message: string;
}

export interface AppPreferences {
  theme: "light" | "dark";
  recentSearches: string[];
  dailyFollowUpChecklists?: Record<
    string,
    {
      date: string;
      completedIds: string[];
    }
  >;
  floatingControlOffsets?: Record<
    string,
    {
      followUps: number;
      assistant: number;
    }
  >;
}

export type ProfileDesignation =
  "Director & CEO" | "Software Developer & Manager" | "Business Operation Manager";

export interface ProfileSettings {
  fullName: string;
  designation: ProfileDesignation | "";
  phone: string;
  /** Data URL saved only in this browser. */
  photo: string;
  bio: string;
  skills: string;
  experience: string;
  education: string;
  certifications: string;
}

export const PROFILE_DESIGNATIONS: ProfileDesignation[] = [
  "Director & CEO",
  "Software Developer & Manager",
  "Business Operation Manager",
];

export interface DocumentDraft {
  id: string;
  type: DocType;
  document: DocumentRecord;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  type: "quotation" | "delivery_note";
  modifiedAt: string;
  changes: string[];
  document: DocumentRecord;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  at: string;
  read: boolean;
  documentType?: DocType;
  documentId?: string;
  taskId?: string;
}

export interface DailyTaskNotification {
  id: string;
  companyId: string;
  recipientId: string;
  taskId: string | null;
  taskTitle: string;
  taskDate: string;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
  readAt: string | null;
}

/** One row of the Profit & Loss ledger. */
export interface FinancialInvoice {
  id: string;
  invoiceNo: string;
  /** ISO date, yyyy-mm-dd */
  date: string;
  customer: string;
  /** Amount recorded for the source: gross invoice amount for P&L records and tax invoices. */
  invoiceAmount: number;
  costBeforeVat: number;
  /** Output VAT is unknown for manually entered P&L records. */
  vatAmount: number | null;
  /** Input VAT is unknown unless it is explicitly recorded. */
  inputVatAmount: number | null;
  status: InvoiceStatus;
  source: "tax_invoice" | "profit_loss_record";
  /** Source-calculated profit, since internal P&L records include cost VAT in their calculation. */
  profitLoss: number;
}

export interface ProfitLossCostItem {
  id: string;
  label: string;
  amount: number;
  lineNumber: number;
  sourceInvoiceItemId?: string | null;
}

export interface ProfitLossRecord {
  id: string;
  paymentStatus: ProfitLossPaymentStatus;
  customerName: string;
  customerTrn: string;
  invoiceNumber: string;
  poNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  linkedInvoiceId: string | null;
  costItems: ProfitLossCostItem[];
  costSubtotal: number;
  costVat: number;
  totalCost: number;
  profitLoss: number;
  marginPercentage: number;
  createdAt: string;
  updatedAt: string;
  newlyAddedAt: string | null;
}

export const GRN_DELIVERY_STATUSES = ["Pending", "Delivered"] as const;
export type GrnDeliveryStatus = (typeof GRN_DELIVERY_STATUSES)[number];

export const GRN_STATUSES = ["Waiting for GRN", "GRN Updated"] as const;
export type GrnStatus = (typeof GRN_STATUSES)[number];

export const GRN_INVOICE_SUBMISSION_STATUSES = ["Not Submitted", "Submitted"] as const;
export type GrnInvoiceSubmissionStatus = (typeof GRN_INVOICE_SUBMISSION_STATUSES)[number];

export const GRN_PAYMENT_STATUSES = [
  "Not Started",
  "Submitted",
  "Invoiced",
  "Approved",
  "Paid",
] as const;
export type GrnPaymentStatus = (typeof GRN_PAYMENT_STATUSES)[number];

export interface GrnInvoiceRecord {
  id: string;
  poNumber: string;
  poValue: number;
  deliveryStatus: GrnDeliveryStatus;
  grnStatus: GrnStatus;
  grnNumber: string;
  invoiceSubmission: GrnInvoiceSubmissionStatus;
  invoiceNumber: string;
  invoiceDate: string;
  paymentStatus: GrnPaymentStatus;
  expectedPaymentDate: string;
  createdAt: string;
  updatedAt: string;
}

export const PROFIT_LOSS_PAYMENT_STATUSES = ["paid", "unpaid", "processing"] as const;
export type ProfitLossPaymentStatus = (typeof PROFIT_LOSS_PAYMENT_STATUSES)[number];

export interface ProfitLossInvoiceSource {
  id: string;
  customerName: string;
  customerTrn: string;
  invoiceNumber: string;
  poNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  linkedRecordId: string | null;
}

export interface ProfitLossRecordDraft {
  id?: string;
  paymentStatus?: ProfitLossPaymentStatus;
  customerName: string;
  customerTrn: string;
  invoiceNumber: string;
  poNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  linkedInvoiceId: string | null;
  costItems: Array<{
    label: string;
    amount: number;
    sourceInvoiceItemId?: string | null;
  }>;
}

export const DOC_LABELS: Record<DocType, string> = {
  quotation: "Quotation",
  delivery_note: "Delivery Note",
  tax_invoice: "Tax Invoice",
};

export const DOC_ROUTES = {
  quotation: "/quotation",
  delivery_note: "/delivery-note",
  tax_invoice: "/tax-invoice",
} as const;

export const DOC_TYPES: DocType[] = ["quotation", "delivery_note", "tax_invoice"];
