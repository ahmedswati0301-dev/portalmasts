import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteDocument,
  importLegacyTaxInvoices,
  listAllDocuments,
  saveDocument,
} from "@/services/documents";
import { countInvoices, listInvoices } from "@/services/invoiceService";
import { listFinancialEntries } from "@/services/profitLossService";
import { listCompanyUsers } from "@/services/auth";
import { expectedPaymentDateFromInvoiceDate } from "@/services/grn-invoice-tracker";
import {
  DAILY_TASK_NOTIFICATION_ID_PREFIX,
  toAppNotification,
} from "@/services/dailyTaskNotifications";
import { legacyTaxInvoiceStorage, storage } from "@/services/storage";
import type {
  AppPreferences,
  CompanySettings,
  DailyTask,
  DailyTaskDraft,
  DailyTaskSheet,
  DocType,
  DocumentDraft,
  DocumentRecord,
  GrnInvoiceRecord,
  ProfileSettings,
  ProfitLossPaymentStatus,
  ProfitLossRecord,
  ProfitLossRecordDraft,
  SupplierRecord,
  TeamMember,
} from "@/types";

/**
 * Every screen reads and writes through these hooks, which call the storage layer.
 * Queries only run in the browser, so pages render a loading state on the server.
 */
const keys = {
  settings: ["settings"] as const,
  documents: ["documents"] as const,
  financials: ["financials"] as const,
  suppliers: ["suppliers"] as const,
  team: ["team"] as const,
  activity: ["activity"] as const,
  preferences: ["preferences"] as const,
  drafts: ["document-drafts"] as const,
  versions: ["document-versions"] as const,
  notifications: ["notifications"] as const,
  profitLossRecords: ["profit-loss-records"] as const,
  profitLossInvoiceSources: ["profit-loss-invoice-sources"] as const,
  dailyTasks: ["daily-tasks"] as const,
  dailyTaskSheets: ["daily-task-sheets"] as const,
  grnInvoiceTracker: ["grn-invoice-tracker"] as const,
};

export const DAILY_TASKS_QUERY_KEY = keys.dailyTasks;
export const DAILY_TASK_NOTIFICATIONS_QUERY_KEY = ["daily-task-notifications"] as const;
export const dailyTaskNotificationsQueryKey = (userId: string | undefined) =>
  [...DAILY_TASK_NOTIFICATIONS_QUERY_KEY, userId ?? "signed-out"] as const;
export const DAILY_TASK_SHEETS_QUERY_KEY = keys.dailyTaskSheets;
export const dailyTaskSheetsQueryKey = (companyId: string | undefined) =>
  [...DAILY_TASK_SHEETS_QUERY_KEY, companyId ?? "no-company"] as const;

function millisecondsUntilNextLocalDay() {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  return Math.max(0, midnight.getTime() - Date.now());
}

export const useSettings = () =>
  useQuery({ queryKey: keys.settings, queryFn: () => storage.settings.read() });

export const useUserProfile = (userId: string) =>
  useQuery({
    queryKey: ["profile", userId],
    queryFn: () => storage.profiles(userId).read(),
    enabled: Boolean(userId),
  });

export const useDocuments = (type: DocType) =>
  useQuery({ queryKey: [...keys.documents, type], queryFn: () => storage.documents[type].list() });

export const useAllDocuments = () =>
  useQuery({ queryKey: [...keys.documents, "all"], queryFn: listAllDocuments });

export const useInvoiceCount = () =>
  useQuery({ queryKey: [...keys.documents, "invoice-count"], queryFn: countInvoices });

export const useFinancials = () =>
  useQuery({ queryKey: keys.financials, queryFn: listFinancialEntries });

export const useProfitLossRecords = () =>
  useQuery({
    queryKey: keys.profitLossRecords,
    queryFn: () => storage.profitLossRecords.list(),
    staleTime: millisecondsUntilNextLocalDay(),
  });

export const useDailyTasks = () =>
  useQuery({
    queryKey: keys.dailyTasks,
    queryFn: () => storage.dailyTasks.list(),
    refetchOnWindowFocus: true,
    staleTime: 5 * 60_000,
  });

export const useGrnInvoiceTracker = () =>
  useQuery({
    queryKey: keys.grnInvoiceTracker,
    queryFn: async () => {
      const records = await storage.grnInvoiceTracker.list();
      return Promise.all(
        records.map(async (record) => {
          if (record.expectedPaymentDate || !record.invoiceDate) return record;
          const expectedPaymentDate = expectedPaymentDateFromInvoiceDate(record.invoiceDate);
          if (!expectedPaymentDate) return record;
          return storage.grnInvoiceTracker.upsert({ ...record, expectedPaymentDate });
        }),
      );
    },
  });

export const useSaveGrnInvoiceRecord = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (record: GrnInvoiceRecord) => storage.grnInvoiceTracker.upsert(record),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.grnInvoiceTracker }),
  });
};

export const useImportGrnInvoiceRecords = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (records: GrnInvoiceRecord[]) => {
      for (const record of records) await storage.grnInvoiceTracker.upsert(record);
      return records.length;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.grnInvoiceTracker }),
  });
};

export const useDeleteGrnInvoiceRecord = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.grnInvoiceTracker.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.grnInvoiceTracker }),
  });
};

export const useDailyTaskSheets = (companyId: string | undefined) =>
  useQuery({
    queryKey: dailyTaskSheetsQueryKey(companyId),
    queryFn: () => storage.dailyTaskSheets.list(),
    enabled: Boolean(companyId),
    refetchOnWindowFocus: true,
    staleTime: 5 * 60_000,
  });

export const useDailyTaskNotifications = (userId: string | undefined) =>
  useQuery({
    queryKey: dailyTaskNotificationsQueryKey(userId),
    queryFn: async () => (await storage.dailyTaskNotifications.list()).map(toAppNotification),
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
  });

export const useCompanyUsers = () =>
  useQuery({ queryKey: ["company-users"], queryFn: listCompanyUsers });

export const useProfitLossInvoiceSources = (enabled = true) =>
  useQuery({
    queryKey: keys.profitLossInvoiceSources,
    queryFn: () => storage.profitLossRecords.listInvoiceSources(),
    enabled,
  });

export const useLegacyTaxInvoices = () =>
  useQuery({
    queryKey: [...keys.documents, "legacy-tax-invoices"],
    queryFn: () => legacyTaxInvoiceStorage.list(),
  });

export const useTeam = () => useQuery({ queryKey: keys.team, queryFn: () => storage.team.list() });

export const useSuppliers = () =>
  useQuery({ queryKey: keys.suppliers, queryFn: () => storage.suppliers.list() });

export const useActivity = () =>
  useQuery({
    queryKey: keys.activity,
    queryFn: async () => (await storage.activity.list()).sort((a, b) => b.at.localeCompare(a.at)),
  });

export const useAppPreferences = () =>
  useQuery({ queryKey: keys.preferences, queryFn: () => storage.preferences.read() });

export const useDocumentDrafts = () =>
  useQuery({ queryKey: keys.drafts, queryFn: () => storage.drafts.list() });

export const useDocumentVersions = (documentId: string | undefined) =>
  useQuery({
    queryKey: [...keys.versions, documentId],
    queryFn: async () =>
      (await storage.versions.list())
        .filter((version) => version.documentId === documentId)
        .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt)),
    enabled: !!documentId,
  });

export const useNotifications = () =>
  useQuery({
    queryKey: keys.notifications,
    queryFn: async () =>
      (await storage.notifications.list()).sort((a, b) => b.at.localeCompare(a.at)),
  });

export const useFinancialDocuments = () =>
  useQuery({
    queryKey: [...keys.financials, "documents"],
    queryFn: () => listInvoices({ status: "finalized" }),
  });

export function useSaveSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: CompanySettings) => storage.settings.write(value),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.settings }),
  });
}

export function useSaveUserProfile(userId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: ProfileSettings) => storage.profiles(userId).write(value),
    onSuccess: () => client.invalidateQueries({ queryKey: ["profile", userId] }),
  });
}

export function useSaveAppPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (value: AppPreferences) => storage.preferences.write(value),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.preferences }),
  });
}

export function useSaveDocumentDraft() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (draft: DocumentDraft) => {
      await storage.drafts.upsert(draft);
      const recent = (await storage.drafts.list()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
      await Promise.all(recent.slice(15).map((oldDraft) => storage.drafts.remove(oldDraft.id)));
      return draft;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.drafts }),
  });
}

export function useRemoveDocumentDraft() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.drafts.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.drafts }),
  });
}

export function useSaveProfitLossRecord() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: ProfitLossRecordDraft) => storage.profitLossRecords.save(draft),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.financials }),
        client.invalidateQueries({ queryKey: keys.profitLossRecords }),
        client.invalidateQueries({ queryKey: keys.profitLossInvoiceSources }),
      ]);
    },
  });
}

export function useUpdateProfitLossPaymentStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      record,
      status,
    }: {
      record: ProfitLossRecord;
      status: ProfitLossPaymentStatus;
    }) => storage.profitLossRecords.updatePaymentStatus(record, status),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: keys.profitLossRecords });
    },
  });
}

export function useDeleteProfitLossRecord() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.profitLossRecords.remove(id),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.financials }),
        client.invalidateQueries({ queryKey: keys.profitLossRecords }),
        client.invalidateQueries({ queryKey: keys.profitLossInvoiceSources }),
      ]);
    },
  });
}

export function useSaveDailyTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (draft: DailyTaskDraft) => storage.dailyTasks.save(draft),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.dailyTasks }),
  });
}

export function useSaveDailyTasks() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (tasks: DailyTask[]) => storage.dailyTasks.saveMany(tasks),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.dailyTasks }),
    onError: () => client.invalidateQueries({ queryKey: keys.dailyTasks }),
  });
}

export function useDeleteDailyTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.dailyTasks.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.dailyTasks }),
  });
}

export function useCreateDailyTaskSheet(companyId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ name, position }: { name: string; position: number }) =>
      storage.dailyTaskSheets.create(name, position),
    onSuccess: (sheet) =>
      client.setQueryData<DailyTaskSheet[]>(dailyTaskSheetsQueryKey(companyId), (current) =>
        [...(current ?? []), sheet].sort((a, b) => a.position - b.position),
      ),
  });
}

export function useSaveDailyTaskSheet(companyId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      sheet,
      expectedUpdatedAt,
    }: {
      sheet: DailyTaskSheet;
      expectedUpdatedAt: string;
    }) => storage.dailyTaskSheets.save(sheet, expectedUpdatedAt),
    onSuccess: (sheet) =>
      client.setQueryData<DailyTaskSheet[]>(dailyTaskSheetsQueryKey(companyId), (current) =>
        (current ?? []).map((item) => (item.id === sheet.id ? sheet : item)),
      ),
  });
}

export function useDeleteDailyTaskSheet(companyId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.dailyTaskSheets.remove(id),
    onSuccess: (_, id) =>
      client.setQueryData<DailyTaskSheet[]>(dailyTaskSheetsQueryKey(companyId), (current) =>
        (current ?? []).filter((item) => item.id !== id),
      ),
  });
}

export function useMarkNotificationRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, read }: { id: string; read: boolean }) => {
      const current = await storage.notifications.get(id);
      if (current) {
        await storage.notifications.upsert({ ...current, read });
      } else if (id.startsWith(DAILY_TASK_NOTIFICATION_ID_PREFIX)) {
        await storage.dailyTaskNotifications.markRead(
          id.slice(DAILY_TASK_NOTIFICATION_ID_PREFIX.length),
          read ? new Date().toISOString() : null,
        );
      }
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.notifications }),
        client.invalidateQueries({ queryKey: DAILY_TASK_NOTIFICATIONS_QUERY_KEY }),
      ]);
    },
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      read,
      includeDailyTaskNotifications,
    }: {
      read: boolean;
      includeDailyTaskNotifications: boolean;
    }) => {
      const current = await storage.notifications.list();
      const localUpdates = Promise.all(
        current
          .filter((entry) => entry.read !== read)
          .map((entry) => storage.notifications.upsert({ ...entry, read })),
      );
      const taskUpdates =
        read && includeDailyTaskNotifications
          ? storage.dailyTaskNotifications.markAllRead(new Date().toISOString())
          : Promise.resolve();
      await Promise.all([localUpdates, taskUpdates]);
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.notifications }),
        client.invalidateQueries({ queryKey: DAILY_TASK_NOTIFICATIONS_QUERY_KEY }),
      ]);
    },
  });
}

function useDocumentInvalidation() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: keys.documents }),
      client.invalidateQueries({ queryKey: keys.financials }),
      client.invalidateQueries({ queryKey: keys.activity }),
      client.invalidateQueries({ queryKey: keys.versions }),
    ]);
}

export function useSaveDocument() {
  const invalidate = useDocumentInvalidation();
  return useMutation({
    mutationFn: (
      input:
        | DocumentRecord
        | {
            document: DocumentRecord;
            manualSerial: boolean;
            isExisting: boolean;
          },
    ) =>
      "document" in input
        ? saveDocument(input.document, {
            manualSerial: input.manualSerial,
            isExisting: input.isExisting,
          })
        : saveDocument(input),
    onSuccess: invalidate,
  });
}

export function useDeleteDocument() {
  const invalidate = useDocumentInvalidation();
  return useMutation({
    mutationFn: (doc: DocumentRecord) => deleteDocument(doc),
    onSuccess: invalidate,
  });
}

export function useImportLegacyTaxInvoices() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: importLegacyTaxInvoices,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.documents }),
        client.invalidateQueries({ queryKey: keys.financials }),
        client.invalidateQueries({ queryKey: [...keys.documents, "legacy-tax-invoices"] }),
      ]);
    },
  });
}

export function useSaveTeamMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (member: TeamMember) => storage.team.upsert(member),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.team }),
  });
}

export function useRemoveTeamMember() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.team.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.team }),
  });
}

export function useSaveSupplier() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (supplier: SupplierRecord) => storage.suppliers.upsert(supplier),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.suppliers }),
  });
}

export function useRemoveSupplier() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => storage.suppliers.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.suppliers }),
  });
}
