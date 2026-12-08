import { formatLongDate } from "@/services/calc";
import type { AppNotification, DailyTaskNotification } from "@/types";
import type { DailyTaskNotificationStore } from "@/services/storage/types";
import {
  listDailyTaskNotificationRows,
  markAllDailyTaskNotificationsRead,
  markDailyTaskNotificationRead,
  subscribeToDailyTaskRealtime,
} from "@/repositories/dailyTaskNotificationsRepository";

export const DAILY_TASK_NOTIFICATION_ID_PREFIX = "daily-task:";

export function toAppNotification(notification: DailyTaskNotification): AppNotification {
  return {
    id: `${DAILY_TASK_NOTIFICATION_ID_PREFIX}${notification.id}`,
    title: `New task: ${notification.taskTitle}`,
    description: `Created by ${notification.createdByName} · ${formatLongDate(notification.taskDate)}`,
    at: notification.createdAt,
    read: notification.readAt !== null,
    ...(notification.taskId ? { taskId: notification.taskId } : {}),
  };
}

export const supabaseDailyTaskNotificationStore: DailyTaskNotificationStore = {
  list: listDailyTaskNotificationRows,
  markRead: markDailyTaskNotificationRead,
  markAllRead: markAllDailyTaskNotificationsRead,
};

export { subscribeToDailyTaskRealtime };
