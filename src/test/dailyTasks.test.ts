import { describe, expect, it } from "vitest";
import { validateDailyTaskDraft } from "@/services/dailyTasks";
import type { DailyTaskDraft } from "@/types";

const validDraft: DailyTaskDraft = {
  title: "Prepare the daily report",
  description: "Collect the team's updates.",
  taskDate: "2026-12-08",
  dueDate: "2026-12-09",
  priority: "high",
  status: "todo",
  assignedTo: null,
};

describe("daily task validation", () => {
  it("accepts an unassigned task with a valid date range", () => {
    expect(() => validateDailyTaskDraft(validDraft)).not.toThrow();
  });

  it("requires a non-empty task title", () => {
    expect(() => validateDailyTaskDraft({ ...validDraft, title: "  " })).toThrow(
      "Enter a task title.",
    );
  });

  it("rejects impossible calendar dates", () => {
    expect(() => validateDailyTaskDraft({ ...validDraft, taskDate: "2026-02-31" })).toThrow(
      "Choose a valid task date.",
    );
  });

  it("does not allow a due date before its task date", () => {
    expect(() => validateDailyTaskDraft({ ...validDraft, dueDate: "2026-12-07" })).toThrow(
      "The due date cannot be earlier than the task date.",
    );
  });
});
