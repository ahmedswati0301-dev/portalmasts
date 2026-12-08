import { getSupabaseClient } from "@/lib/supabase";
import type { DailyTaskNotification } from "@/types";
import type { Database } from "@/types/database";

type DailyTaskNotificationRow = Database["public"]["Tables"]["daily_task_notifications"]["Row"];

function mapNotification(row: DailyTaskNotificationRow): DailyTaskNotification {
  return {
    id: row.id,
    companyId: row.company_id,
    recipientId: row.recipient_id,
    taskId: row.task_id,
    taskTitle: row.task_title,
    taskDate: row.task_date,
    createdBy: row.created_by,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    readAt: row.read_at,
  };
}

export async function listDailyTaskNotificationRows(): Promise<DailyTaskNotification[]> {
  const { data, error } = await getSupabaseClient()
    .from("daily_task_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map(mapNotification);
}

export async function markDailyTaskNotificationRead(
  id: string,
  readAt: string | null,
): Promise<void> {
  const { data, error } = await getSupabaseClient()
    .from("daily_task_notifications")
    .update({ read_at: readAt })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("The task notification was not found or is no longer available.");
}

export async function markAllDailyTaskNotificationsRead(readAt: string): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("daily_task_notifications")
    .update({ read_at: readAt })
    .is("read_at", null);
  if (error) throw error;
}

export function subscribeToDailyTaskRealtime(
  userId: string,
  onNotification: (notification: DailyTaskNotification) => void,
  onTasksChanged: () => void,
  onStatus: (status: string) => void,
) {
  return getSupabaseClient()
    .channel(`daily-task-updates:${userId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "daily_task_notifications",
        filter: `recipient_id=eq.${userId}`,
      },
      (payload) => onNotification(mapNotification(payload.new as DailyTaskNotificationRow)),
    )
    .on("postgres_changes", { event: "*", schema: "public", table: "daily_tasks" }, onTasksChanged)
    .subscribe(onStatus);
}
