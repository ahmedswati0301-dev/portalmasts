import { getMyAccess } from "@/services/auth";
import { getSupabaseClient } from "@/lib/supabase";
import type { DailyTask, DailyTaskDraft } from "@/types";
import type { Database } from "@/types/database";

type DailyTaskRow = Database["public"]["Tables"]["daily_tasks"]["Row"];

export async function requireApprovedMember() {
  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in to access shared Daily Tasks.");

  const access = await getMyAccess();
  if (access?.approvalStatus !== "approved" || !access.companyId) {
    throw new Error("An approved company membership is required to access Daily Tasks.");
  }

  return { companyId: access.companyId, userId: data.session.user.id };
}

function mapTask(row: DailyTaskRow): DailyTask {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    taskDate: row.task_date,
    dueDate: row.due_date,
    priority: row.priority,
    status: row.status,
    assignedTo: row.assigned_to,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listDailyTaskRows(): Promise<DailyTask[]> {
  await requireApprovedMember();
  const rows: DailyTaskRow[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getSupabaseClient()
      .from("daily_tasks")
      .select("*")
      .order("task_date", { ascending: true })
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows.map(mapTask);
}

export async function getDailyTaskRow(id: string): Promise<DailyTask | null> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_tasks")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? mapTask(data) : null;
}

export async function saveDailyTaskRow(draft: DailyTaskDraft): Promise<DailyTask> {
  const { companyId, userId } = await requireApprovedMember();
  const client = getSupabaseClient();
  const values = {
    title: draft.title,
    description: draft.description,
    task_date: draft.taskDate,
    due_date: draft.dueDate,
    priority: draft.priority,
    status: draft.status,
    assigned_to: draft.assignedTo,
  };

  const { data, error } = draft.id
    ? await client.from("daily_tasks").update(values).eq("id", draft.id).select("*").maybeSingle()
    : await client
        .from("daily_tasks")
        .insert({ ...values, company_id: companyId, created_by: userId })
        .select("*")
        .single();

  if (error) throw error;
  if (!data) throw new Error("The task was not found or you do not have permission to update it.");
  return mapTask(data);
}

export async function saveDailyTaskRows(tasks: DailyTask[]): Promise<void> {
  if (tasks.length === 0) return;
  await requireApprovedMember();
  const client = getSupabaseClient();
  let saved = 0;
  for (const task of tasks) {
    const { data, error } = await client
      .from("daily_tasks")
      .update({
        title: task.title,
        description: task.description,
        task_date: task.taskDate,
        due_date: task.dueDate,
        priority: task.priority,
        status: task.status,
        assigned_to: task.assignedTo,
      })
      .eq("id", task.id)
      .select("id")
      .maybeSingle();
    if (error) {
      throw new Error(
        `Saved ${saved} of ${tasks.length} spreadsheet rows. Remaining updates failed: ${error.message}`,
      );
    }
    if (!data) {
      throw new Error(
        `Saved ${saved} of ${tasks.length} spreadsheet rows. A task was unavailable or could not be updated.`,
      );
    }
    saved += 1;
  }
}

export async function deleteDailyTaskRow(id: string): Promise<void> {
  await requireApprovedMember();
  const { data, error } = await getSupabaseClient()
    .from("daily_tasks")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new Error("The task could not be deleted; only its creator or an admin can delete it.");
}
