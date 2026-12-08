import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_STATUSES,
  type DailyTask,
  type DailyTaskDraft,
  type DailyTaskPriority,
  type DailyTaskStatus,
} from "@/types";
import type { DailyTaskStore } from "@/services/storage/types";
import {
  deleteDailyTaskRow,
  getDailyTaskRow,
  listDailyTaskRows,
  saveDailyTaskRow,
  saveDailyTaskRows,
} from "@/repositories/dailyTasksRepository";

export function isDailyTaskStatus(value: string): value is DailyTaskStatus {
  return DAILY_TASK_STATUSES.some((status) => status === value);
}

export function isDailyTaskPriority(value: string): value is DailyTaskPriority {
  return DAILY_TASK_PRIORITIES.some((priority) => priority === value);
}

export function validateDailyTaskDraft(draft: DailyTaskDraft) {
  const isValidIsoDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  const title = draft.title.trim();
  if (!title) throw new Error("Enter a task title.");
  if (title.length > 200) throw new Error("Task titles must be 200 characters or fewer.");
  if (draft.description.length > 4000) {
    throw new Error("Task notes must be 4,000 characters or fewer.");
  }
  if (!isValidIsoDate(draft.taskDate)) throw new Error("Choose a valid task date.");
  if (draft.dueDate && !isValidIsoDate(draft.dueDate)) {
    throw new Error("Choose a valid due date.");
  }
  if (draft.dueDate && draft.dueDate < draft.taskDate) {
    throw new Error("The due date cannot be earlier than the task date.");
  }
  if (!isDailyTaskPriority(draft.priority)) throw new Error("Choose a valid priority.");
  if (!isDailyTaskStatus(draft.status)) throw new Error("Choose a valid task status.");
}

function normalizeDraft(draft: DailyTaskDraft): DailyTaskDraft {
  validateDailyTaskDraft(draft);
  return {
    ...draft,
    title: draft.title.trim(),
    description: draft.description.trim(),
  };
}

export function saveDailyTask(draft: DailyTaskDraft) {
  return saveDailyTaskRow(normalizeDraft(draft));
}

export function saveDailyTasks(tasks: DailyTask[]) {
  const ids = new Set<string>();
  for (const task of tasks) {
    if (ids.has(task.id)) throw new Error("The spreadsheet contains duplicate task rows.");
    ids.add(task.id);
    normalizeDraft({
      id: task.id,
      title: task.title,
      description: task.description,
      taskDate: task.taskDate,
      dueDate: task.dueDate,
      priority: task.priority,
      status: task.status,
      assignedTo: task.assignedTo,
    });
  }
  return saveDailyTaskRows(
    tasks.map((task) => ({
      ...task,
      title: task.title.trim(),
      description: task.description.trim(),
    })),
  );
}

export const supabaseDailyTaskStore: DailyTaskStore = {
  list: listDailyTaskRows,
  get: getDailyTaskRow,
  upsert: (task) =>
    saveDailyTask({
      id: task.id,
      title: task.title,
      description: task.description,
      taskDate: task.taskDate,
      dueDate: task.dueDate,
      priority: task.priority,
      status: task.status,
      assignedTo: task.assignedTo,
    }),
  save: saveDailyTask,
  saveMany: saveDailyTasks,
  remove: deleteDailyTaskRow,
};
