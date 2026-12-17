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
} from "./types";
import { supabaseInvoiceStore } from "@/services/invoiceService";
import { supabaseProfitLossStore } from "@/services/profitLossRecords";
import { supabaseDailyTaskStore } from "@/services/dailyTasks";
import { supabaseDailyTaskNotificationStore } from "@/services/dailyTaskNotifications";
import { supabaseDailyTaskSheetStore } from "@/services/dailyTaskSheets";

export type {
  CollectionStore,
  DailyTaskNotificationStore,
  DailyTaskStore,
  ProfitLossStore,
  SingletonStore,
} from "./types";

/**
 * The one place that decides where each kind of record lives.
 *
 * Tax invoices, internal Profit & Loss records, and shared Daily Tasks use Supabase.
 * Other documents and app settings stay in localStorage.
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
  versions: CollectionStore<DocumentVersion>;
  notifications: CollectionStore<AppNotification>;
  dailyTaskNotifications: DailyTaskNotificationStore;
  dailyTaskSheets: DailyTaskSheetStore;
  profitLossRecords: ProfitLossStore;
  dailyTasks: DailyTaskStore;
  grnInvoiceTracker: GrnInvoiceTrackerStore;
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
  }),
  drafts: createLocalCollection<DocumentDraft>("ds.document-drafts"),
  versions: createLocalCollection<DocumentVersion>("ds.document-versions"),
  notifications: createLocalCollection<AppNotification>("ds.notifications"),
  dailyTaskNotifications: supabaseDailyTaskNotificationStore,
  dailyTaskSheets: supabaseDailyTaskSheetStore,
  profitLossRecords: supabaseProfitLossStore,
  dailyTasks: supabaseDailyTaskStore,
  grnInvoiceTracker: createLocalCollection<GrnInvoiceRecord>("ds.grn-invoice-tracker"),
};

/** Read-only source for the explicit, non-destructive import of pre-Supabase invoices. */
export const legacyTaxInvoiceStorage = createLocalCollection<DocumentRecord>(
  "ds.documents.tax_invoice",
);
