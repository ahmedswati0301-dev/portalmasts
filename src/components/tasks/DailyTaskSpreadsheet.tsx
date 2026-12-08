import { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CompanyUser } from "@/services/auth";
import { DAILY_TASK_PRIORITIES, DAILY_TASK_STATUSES, type DailyTask } from "@/types";
import { isDailyTaskPriority, isDailyTaskStatus } from "@/services/dailyTasks";

type Props = {
  tasks: DailyTask[];
  visibleTasks: DailyTask[];
  members: CompanyUser[];
  isSaving: boolean;
  onSave: (tasks: DailyTask[]) => void;
};

function sameEditableValues(left: DailyTask, right: DailyTask) {
  return (
    left.title === right.title &&
    left.description === right.description &&
    left.taskDate === right.taskDate &&
    left.dueDate === right.dueDate &&
    left.priority === right.priority &&
    left.status === right.status &&
    left.assignedTo === right.assignedTo
  );
}

export function DailyTaskSpreadsheet({ tasks, visibleTasks, members, isSaving, onSave }: Props) {
  const [edits, setEdits] = useState<Record<string, DailyTask>>({});
  const changedRows = tasks.flatMap((task) => {
    const edit = edits[task.id];
    return edit && !sameEditableValues(edit, task) ? [edit] : [];
  });
  const rows = visibleTasks.map((task) => edits[task.id] ?? task);

  useEffect(() => {
    const sourceById = new Map(tasks.map((task) => [task.id, task]));
    setEdits((current) => {
      let changed = false;
      const next = { ...current };
      for (const [id, edit] of Object.entries(current)) {
        const source = sourceById.get(id);
        if (!source || sameEditableValues(edit, source)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [tasks]);

  const update = <K extends keyof DailyTask>(task: DailyTask, key: K, value: DailyTask[K]) =>
    setEdits((current) => ({
      ...current,
      [task.id]: { ...(current[task.id] ?? task), [key]: value },
    }));

  const memberName = (id: string) => {
    const member = members.find((item) => item.id === id);
    return member ? member.display_name.trim() || member.email : "Unavailable member";
  };
  const creatorName = (id: string | null) => {
    if (!id) return "Former member";
    const member = members.find((item) => item.id === id);
    return member ? member.display_name.trim() || member.email : "Former member";
  };

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-navy">Spreadsheet view</p>
          <p className="text-xs text-muted-foreground">
            Edit cells, then save them to the shared team task list.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {rows.length} rows{changedRows.length ? ` · ${changedRows.length} unsaved` : ""}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSaving || changedRows.length === 0}
            onClick={() => setEdits({})}
          >
            <RotateCcw /> Discard
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSaving || changedRows.length === 0}
            onClick={() => onSave(changedRows)}
          >
            <Save /> {isSaving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          No tasks in this view yet. Create a task to start your shared sheet.
        </p>
      ) : (
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full min-w-[1660px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-navy text-left text-navy-foreground">
              <tr>
                {[
                  "Task",
                  "Task date",
                  "Due date",
                  "Assignee",
                  "Created by",
                  "Priority",
                  "Status",
                  "Notes",
                ].map((heading) => (
                  <th key={heading} className="whitespace-nowrap px-3 py-3 font-semibold">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border align-top hover:bg-muted/20">
                  <td className="min-w-60 px-3 py-2">
                    <Input
                      aria-label={`Task title for ${row.title}`}
                      maxLength={200}
                      value={row.title}
                      onChange={(event) => update(row, "title", event.target.value)}
                      className="h-9 min-w-56 bg-background"
                    />
                  </td>
                  <td className="w-40 px-3 py-2">
                    <Input
                      aria-label={`Task date for ${row.title}`}
                      type="date"
                      value={row.taskDate}
                      onChange={(event) => update(row, "taskDate", event.target.value)}
                      className="h-9 min-w-36 bg-background"
                    />
                  </td>
                  <td className="w-40 px-3 py-2">
                    <Input
                      aria-label={`Due date for ${row.title}`}
                      type="date"
                      min={row.taskDate}
                      value={row.dueDate ?? ""}
                      onChange={(event) => update(row, "dueDate", event.target.value || null)}
                      className="h-9 min-w-36 bg-background"
                    />
                  </td>
                  <td className="w-56 px-3 py-2">
                    <Select
                      value={row.assignedTo ?? "unassigned"}
                      onValueChange={(value) =>
                        update(row, "assignedTo", value === "unassigned" ? null : value)
                      }
                    >
                      <SelectTrigger aria-label={`Assignee for ${row.title}`} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="unassigned">Unassigned · everyone</SelectItem>
                        {row.assignedTo &&
                          !members.some((member) => member.id === row.assignedTo) && (
                            <SelectItem value={row.assignedTo}>
                              {memberName(row.assignedTo)}
                            </SelectItem>
                          )}
                        {members.map((member) => (
                          <SelectItem key={member.id} value={member.id}>
                            {member.display_name.trim() || member.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="w-48 px-3 py-2 text-xs font-medium text-muted-foreground">
                    {creatorName(row.createdBy)}
                  </td>
                  <td className="w-36 px-3 py-2">
                    <Select
                      value={row.priority}
                      onValueChange={(value) => {
                        if (isDailyTaskPriority(value)) update(row, "priority", value);
                      }}
                    >
                      <SelectTrigger aria-label={`Priority for ${row.title}`} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAILY_TASK_PRIORITIES.map((priority) => (
                          <SelectItem key={priority} value={priority}>
                            {priority.charAt(0).toUpperCase() + priority.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="w-40 px-3 py-2">
                    <Select
                      value={row.status}
                      onValueChange={(value) => {
                        if (isDailyTaskStatus(value)) update(row, "status", value);
                      }}
                    >
                      <SelectTrigger aria-label={`Status for ${row.title}`} className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAILY_TASK_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {status === "todo"
                              ? "To do"
                              : status === "in_progress"
                                ? "In progress"
                                : "Done"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="w-[360px] px-3 py-2">
                    <Textarea
                      aria-label={`Notes for ${row.title}`}
                      maxLength={4000}
                      rows={2}
                      value={row.description}
                      onChange={(event) => update(row, "description", event.target.value)}
                      className="min-h-9 min-w-[340px] bg-background"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
