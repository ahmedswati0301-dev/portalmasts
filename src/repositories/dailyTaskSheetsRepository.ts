import { getSupabaseClient } from "@/lib/supabase";
import { requireApprovedMember } from "@/repositories/companyAccessRepository";
import type { DailyTaskSheet } from "@/types";
import type { Database, Json } from "@/types/database";

type DailyTaskSheetRow = Database["public"]["Tables"]["daily_task_sheets"]["Row"];

function mapCells(value: Json): Record<string, string> {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    throw new Error("The saved spreadsheet cells have an invalid format.");
  }
  const cells: Record<string, string> = {};
  for (const [key, cell] of Object.entries(value)) {
    if (typeof cell !== "string") {
      throw new Error("The saved spreadsheet cells have an invalid value.");
    }
    cells[key] = cell;
  }
  return cells;
}

function mapSheet(row: DailyTaskSheetRow): DailyTaskSheet {
  return {
    id: row.id,
    name: row.name,
    position: row.position,
    rowCount: row.row_count,
    columnCount: row.column_count,
    cells: mapCells(row.cells),
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listDailyTaskSheetRows(): Promise<DailyTaskSheet[]> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_task_sheets")
    .select("*")
    .order("position")
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data.map(mapSheet);
}

export async function createDailyTaskSheetRow(
  name: string,
  position: number,
): Promise<DailyTaskSheet> {
  const { companyId, userId } = await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_task_sheets")
    .insert({
      company_id: companyId,
      created_by: userId,
      updated_by: userId,
      name,
      position,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapSheet(data);
}

export async function saveDailyTaskSheetRow(
  sheet: DailyTaskSheet,
  expectedUpdatedAt: string,
): Promise<DailyTaskSheet> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_task_sheets")
    .update({
      name: sheet.name,
      row_count: sheet.rowCount,
      column_count: sheet.columnCount,
      cells: sheet.cells,
    })
    .eq("id", sheet.id)
    .eq("updated_at", expectedUpdatedAt)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error("This sheet changed elsewhere. Refresh it before saving your edits.");
  }
  return mapSheet(data);
}

export async function deleteDailyTaskSheetRow(id: string): Promise<void> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_task_sheets")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The sheet was not found or could not be deleted.");
}

export function subscribeToDailyTaskSheetsRealtime(
  companyId: string,
  userId: string,
  onChange: () => void,
  onStatus: (status: string) => void,
) {
  return getSupabaseClient()
    .channel(`daily-task-sheets:${companyId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "daily_task_sheets",
        filter: `company_id=eq.${companyId}`,
      },
      (payload) => {
        const row = payload.eventType === "DELETE" ? payload.old : payload.new;
        if ("updated_by" in row && row.updated_by === userId) return;
        onChange();
      },
    )
    .subscribe(onStatus);
}
