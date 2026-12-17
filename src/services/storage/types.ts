import type {
  DailyTask,
  DailyTaskDraft,
  DailyTaskSheet,
  DailyTaskNotification,
  GrnInvoiceRecord,
  ProfitLossInvoiceSource,
  ProfitLossPaymentStatus,
  ProfitLossRecord,
  ProfitLossRecordDraft,
  SavedPurchaseOrder,
} from "@/types";

/**
 * Storage contracts. The UI and services only ever talk to these interfaces, so swapping
 * browser storage for a real database means writing one new implementation and changing
 * the wiring in ./index.ts — nothing else.
 */
export interface CollectionStore<T extends { id: string }> {
  list(): Promise<T[]>;
  get(id: string): Promise<T | null>;
  upsert(item: T, options?: DocumentNumberSaveOptions): Promise<T>;
  remove(id: string): Promise<void>;
}

export interface DocumentNumberSaveOptions {
  manualSerial?: boolean;
  isExisting?: boolean;
  preserveLegacyNumber?: boolean;
}

export interface SingletonStore<T> {
  read(): Promise<T>;
  write(value: T): Promise<T>;
}

export interface ProfitLossStore extends CollectionStore<ProfitLossRecord> {
  save(draft: ProfitLossRecordDraft): Promise<ProfitLossRecord>;
  updatePaymentStatus(record: ProfitLossRecord, status: ProfitLossPaymentStatus): Promise<void>;
  listInvoiceSources(): Promise<ProfitLossInvoiceSource[]>;
}

export interface DailyTaskStore extends CollectionStore<DailyTask> {
  save(draft: DailyTaskDraft): Promise<DailyTask>;
  saveMany(tasks: DailyTask[]): Promise<void>;
}

export interface DailyTaskNotificationStore {
  list(): Promise<DailyTaskNotification[]>;
  markRead(id: string, readAt: string | null): Promise<void>;
  markAllRead(readAt: string): Promise<void>;
}

export interface DailyTaskSheetStore {
  list(): Promise<DailyTaskSheet[]>;
  create(name: string, position: number): Promise<DailyTaskSheet>;
  save(sheet: DailyTaskSheet, expectedUpdatedAt: string): Promise<DailyTaskSheet>;
  remove(id: string): Promise<void>;
}

export type GrnInvoiceTrackerStore = CollectionStore<GrnInvoiceRecord>;

export type PurchaseOrderStore = CollectionStore<SavedPurchaseOrder>;
