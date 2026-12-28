import type {
  ActivityEntry,
  AppNotification,
  AppPreferences,
  CompanySettings,
  DailyTask,
  DailyTaskSheet,
  DocumentDraft,
  DocType,
  DocumentRecord,
  DocumentVersion,
  GrnInvoiceRecord,
  ProfitLossRecord,
  ProfileSettings,
  SupplierRecord,
  TeamMember,
  SavedPurchaseOrder,
} from "@/types";
import { DEFAULT_SETTINGS } from "./defaults";
import { createLocalCollection, createLocalSingleton } from "./local";
import type {
  CollectionStore,
  DailyTaskNotificationStore,
  DailyTaskSheetStore,
  GrnInvoiceTrackerStore,
  DailyTaskStore,
  ProfitLossStore,
  SingletonStore,
  PurchaseOrderStore,
} from "./types";
import { supabaseInvoiceStore } from "@/services/invoiceService";
import { supabaseProfitLossStore } from "@/services/profitLossRecords";
import { supabaseDailyTaskStore } from "@/services/dailyTasks";
import { supabaseDailyTaskNotificationStore } from "@/services/dailyTaskNotifications";
import { supabaseDailyTaskSheetStore } from "@/services/dailyTaskSheets";
import { createSupabaseGrnInvoiceTrackerStore } from "@/services/grnInvoiceTrackerStorage";
import { expectedPaymentDateFromInvoiceDate } from "@/services/grn-invoice-tracker";

type StarterGrnInvoiceRow = Pick<
  GrnInvoiceRecord,
  "poNumber" | "poValue" | "invoiceNumber" | "invoiceDate"
> &
  Partial<Pick<GrnInvoiceRecord, "grnStatus" | "invoiceSubmission" | "paymentStatus">>;

const starterGrnInvoiceRows: StarterGrnInvoiceRow[] = [
  {
    poNumber: "PO3143119379",
    poValue: 36750,
    invoiceNumber: "MASTS-INV-26-0014A",
    invoiceDate: "2026-12-14",
    grnStatus: "Waiting for GRN",
    invoiceSubmission: "Not Submitted",
    paymentStatus: "Not Started",
  },
  {
    poNumber: "PO3113156663",
    poValue: 10448,
    invoiceNumber: "MASTS-INV-XII-26-0001",
    invoiceDate: "2026-12-08",
    paymentStatus: "Invoiced",
  },
  {
    poNumber: "PO6311-002767",
    poValue: 45093,
    invoiceNumber: "372-2026",
    invoiceDate: "2026-11-05",
    paymentStatus: "Approved",
  },
  {
    poNumber: "PO3147003692",
    poValue: 12600,
    invoiceNumber: "INV-MASTS-380-2026",
    invoiceDate: "2026-11-16",
    paymentStatus: "Paid",
  },
  {
    poNumber: "PO6321-000575",
    poValue: 7806,
    invoiceNumber: "TAX INVOICE 370-2026",
    invoiceDate: "2026-11-03",
  },
  {
    poNumber: "PO6311-002869",
    poValue: 52920,
    invoiceNumber: "MASTS-373-2026",
    invoiceDate: "2026-11-04",
  },
  {
    poNumber: "PO6311-002768",
    poValue: 14700,
    invoiceNumber: "371-2026",
    invoiceDate: "2026-11-02",
  },
  {
    poNumber: "PO6311-001993",
    poValue: 6300,
    invoiceNumber: "MASTS/349-2026",
    invoiceDate: "",
  },
];

function seedGrnInvoiceTracker(): GrnInvoiceRecord[] {
  const now = new Date().toISOString();
  return starterGrnInvoiceRows.map((row, index) => ({
    ...row,
    id: `grn-tracker-starter-${index + 1}`,
    deliveryStatus: "Delivered",
    grnStatus: row.grnStatus ?? "GRN Updated",
    grnNumber: "",
    invoiceSubmission: row.invoiceSubmission ?? "Submitted",
    paymentStatus: row.paymentStatus ?? "Submitted",
    expectedPaymentDate: expectedPaymentDateFromInvoiceDate(row.invoiceDate),
    createdAt: now,
    updatedAt: now,
  }));
}

export type {
  CollectionStore,
  DailyTaskNotificationStore,
  DailyTaskStore,
  ProfitLossStore,
  SingletonStore,
  PurchaseOrderStore,
} from "./types";

const legacyGrnInvoiceTrackerStorage: Pick<
  CollectionStore<GrnInvoiceRecord>,
  "list"
> = createLocalCollection<GrnInvoiceRecord>("ds.grn-invoice-tracker", seedGrnInvoiceTracker);

/**
 * The one place that decides where each kind of record lives.
 *
 * Tax invoices, internal Profit & Loss records, shared Daily Tasks, and the GRN tracker use
 * Supabase. Other documents and app settings stay in localStorage.
 */
export const storage: {
  documents: Record<DocType, CollectionStore<DocumentRecord>>;
  settings: SingletonStore<CompanySettings>;
  profiles: (userId: string) => SingletonStore<ProfileSettings>;
  suppliers: CollectionStore<SupplierRecord>;
  team: CollectionStore<TeamMember>;
  activity: CollectionStore<ActivityEntry>;
  preferences: SingletonStore<AppPreferences>;
  drafts: CollectionStore<DocumentDraft>;
  recentEdits: CollectionStore<DocumentDraft>;
  versions: CollectionStore<DocumentVersion>;
  notifications: CollectionStore<AppNotification>;
  dailyTaskNotifications: DailyTaskNotificationStore;
  dailyTaskSheets: DailyTaskSheetStore;
  profitLossRecords: ProfitLossStore;
  dailyTasks: DailyTaskStore;
  grnInvoiceTracker: GrnInvoiceTrackerStore;
  purchaseOrders: PurchaseOrderStore;
} = {
  documents: {
    quotation: createLocalCollection<DocumentRecord>("ds.documents.quotation"),
    delivery_note: createLocalCollection<DocumentRecord>("ds.documents.delivery_note"),
    tax_invoice: supabaseInvoiceStore,
  },
  settings: createLocalSingleton<CompanySettings>("ds.settings", DEFAULT_SETTINGS),
  profiles: (userId) =>
    createLocalSingleton<ProfileSettings>(`ds.profile.${userId}`, {
      fullName: "",
      designation: "",
      phone: "",
      photo: "",
      bio: "",
      skills: "",
      experience: "",
      education: "",
      certifications: "",
    }),
  suppliers: createLocalCollection<SupplierRecord>("ds.suppliers"),
  team: createLocalCollection<TeamMember>("ds.team"),
  activity: createLocalCollection<ActivityEntry>("ds.activity"),
  preferences: createLocalSingleton<AppPreferences>("ds.preferences", {
    theme: "light",
    recentSearches: [],
    dailyFollowUpChecklists: {},
  }),
  drafts: createLocalCollection<DocumentDraft>("ds.document-drafts"),
  recentEdits: createLocalCollection<DocumentDraft>("ds.recent-document-edits"),
  versions: createLocalCollection<DocumentVersion>("ds.document-versions"),
  notifications: createLocalCollection<AppNotification>("ds.notifications"),
  dailyTaskNotifications: supabaseDailyTaskNotificationStore,
  dailyTaskSheets: supabaseDailyTaskSheetStore,
  profitLossRecords: supabaseProfitLossStore,
  dailyTasks: supabaseDailyTaskStore,
  grnInvoiceTracker: createSupabaseGrnInvoiceTrackerStore(
    legacyGrnInvoiceTrackerStorage,
    createLocalSingleton<Record<string, true>>("ds.grn-invoice-tracker-sync", {}),
  ),
  purchaseOrders: createLocalCollection<SavedPurchaseOrder>("ds.purchase-orders"),
};

/** Read-only source for the explicit, non-destructive import of pre-Supabase invoices. */
export const legacyTaxInvoiceStorage = createLocalCollection<DocumentRecord>(
  "ds.documents.tax_invoice",
);

/** Read-only source records retained until their company-scoped Supabase sync succeeds. */
export { legacyGrnInvoiceTrackerStorage };
