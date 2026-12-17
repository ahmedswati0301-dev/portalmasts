import type { GrnInvoiceRecord } from "@/types";
import type {
  CollectionStore,
  GrnInvoiceTrackerStore,
  SingletonStore,
} from "@/services/storage/types";
import {
  deleteGrnInvoiceRow,
  getGrnInvoiceRow,
  listGrnInvoiceRows,
  saveGrnInvoiceRow,
} from "@/repositories/grnInvoiceTrackerRepository";

type SyncMarkers = Record<string, true>;

export function createSupabaseGrnInvoiceTrackerStore(
  legacyStore: Pick<CollectionStore<GrnInvoiceRecord>, "list">,
  syncMarkers: SingletonStore<SyncMarkers>,
): GrnInvoiceTrackerStore {
  return {
    list: () => listGrnInvoiceRows(legacyStore, syncMarkers),
    get: (id) => getGrnInvoiceRow(id, legacyStore, syncMarkers),
    upsert: (record) => saveGrnInvoiceRow(record, legacyStore, syncMarkers),
    remove: (id) => deleteGrnInvoiceRow(id, legacyStore, syncMarkers),
  };
}
