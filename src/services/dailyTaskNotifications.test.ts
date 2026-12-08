import { describe, expect, it } from "vitest";
import { toAppNotification } from "./dailyTaskNotifications";
import type { DailyTaskNotification } from "@/types";

const notification: DailyTaskNotification = {
  id: "notification-id",
  companyId: "company-id",
  recipientId: "recipient-id",
  taskId: "task-id",
  taskTitle: "Prepare monthly report",
  taskDate: "2026-12-08",
  createdBy: "creator-id",
  createdByName: "A teammate",
  createdAt: "2026-12-08T10:00:00.000Z",
  readAt: null,
};

describe("daily task notifications", () => {
  it("maps new task notices into the shared notification center", () => {
    expect(toAppNotification(notification)).toEqual({
      id: "daily-task:notification-id",
      title: "New task: Prepare monthly report",
      description: "Created by A teammate · 8 December 2026",
      at: "2026-12-08T10:00:00.000Z",
      read: false,
      taskId: "task-id",
    });
  });

  it("keeps notices readable after the task itself is removed", () => {
    const removedTaskNotification = toAppNotification({ ...notification, taskId: null });
    expect(removedTaskNotification.read).toBe(false);
    expect(removedTaskNotification.taskId).toBeUndefined();
  });
});
