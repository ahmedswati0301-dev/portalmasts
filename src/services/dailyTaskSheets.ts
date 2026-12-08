import type { DailyTaskSheet } from "@/types";
import type { DailyTaskSheetStore } from "@/services/storage/types";
import {
  createDailyTaskSheetRow,
  deleteDailyTaskSheetRow,
  listDailyTaskSheetRows,
  saveDailyTaskSheetRow,
  subscribeToDailyTaskSheetsRealtime,
} from "@/repositories/dailyTaskSheetsRepository";

export const supabaseDailyTaskSheetStore: DailyTaskSheetStore = {
  list: listDailyTaskSheetRows,
  create: createDailyTaskSheetRow,
  save: (sheet, expectedUpdatedAt) => saveDailyTaskSheetRow(sheet, expectedUpdatedAt),
  remove: deleteDailyTaskSheetRow,
};

export { subscribeToDailyTaskSheetsRealtime };
