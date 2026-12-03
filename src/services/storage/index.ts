import type {
  ActivityEntry,
  AppNotification,
  AppPreferences,
  CompanySettings,
  DocumentDraft,
  DocType,
  DocumentRecord,
  DocumentVersion,
  TeamMember,
} from "@/types";
import { DEFAULT_SETTINGS } from "./defaults";
import { createLocalCollection, createLocalSingleton } from "./local";
import type { CollectionStore, SingletonStore } from "./types";
import { supabaseInvoiceStore } from "@/services/invoiceService";

export type { CollectionStore, SingletonStore } from "./types";

/**
 * The one place that decides where each kind of record lives.
 *
 * Tax invoices use Supabase. Other documents and app settings stay in localStorage.
 */
export const storage: {
  documents: Record<DocType, CollectionStore<DocumentRecord>>;
  settings: SingletonStore<CompanySettings>;
  team: CollectionStore<TeamMember>;
  activity: CollectionStore<ActivityEntry>;
  preferences: SingletonStore<AppPreferences>;
  drafts: CollectionStore<DocumentDraft>;
  versions: CollectionStore<DocumentVersion>;
  notifications: CollectionStore<AppNotification>;
} = {
  documents: {
    quotation: createLocalCollection<DocumentRecord>("ds.documents.quotation"),
    delivery_note: createLocalCollection<DocumentRecord>("ds.documents.delivery_note"),
    tax_invoice: supabaseInvoiceStore,
  },
  settings: createLocalSingleton<CompanySettings>("ds.settings", DEFAULT_SETTINGS),
  team: createLocalCollection<TeamMember>("ds.team"),
  activity: createLocalCollection<ActivityEntry>("ds.activity"),
  preferences: createLocalSingleton<AppPreferences>("ds.preferences", {
    theme: "light",
    recentSearches: [],
  }),
  drafts: createLocalCollection<DocumentDraft>("ds.document-drafts"),
  versions: createLocalCollection<DocumentVersion>("ds.document-versions"),
  notifications: createLocalCollection<AppNotification>("ds.notifications"),
};

/** Read-only source for the explicit, non-destructive import of pre-Supabase invoices. */
export const legacyTaxInvoiceStorage = createLocalCollection<DocumentRecord>(
  "ds.documents.tax_invoice",
);
