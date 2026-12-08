import { useEffect, useState } from "react";
import { CheckCircle2, FileSpreadsheet, RotateCcw, Save } from "lucide-react";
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
    <div className="overflow-hidden rounded-xl border border-emerald-200/80 bg-white shadow-[0_12px_30px_-24px_rgba(15,23,42,0.5)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50/90 via-white to-white px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-[#107c41] text-white shadow-sm">
            <FileSpreadsheet className="size-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-navy">Task spreadsheet</p>
              <span className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                Editable sheet
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Update cells inline, then save your changes to the team workspace.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {changedRows.length ? (
              <>
                <span className="size-2 rounded-full bg-amber-500" />
                {changedRows.length} unsaved
              </>
            ) : (
              <>
                <CheckCircle2 className="size-4 text-emerald-600" />
                All changes saved
              </>
            )}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSaving || changedRows.length === 0}
            onClick={() => setEdits({})}
            className="h-9 rounded-lg border-slate-200 bg-white"
          >
            <RotateCcw className="size-4" /> Discard
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSaving || changedRows.length === 0}
            onClick={() => onSave(changedRows)}
            className="h-9 rounded-lg bg-[#107c41] text-white hover:bg-[#0b6333]"
          >
            <Save className="size-4" /> {isSaving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <FileSpreadsheet className="mx-auto size-8 text-emerald-600/70" />
          <p className="mt-3 text-sm font-semibold text-navy">This sheet is ready for tasks</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Create a task or choose another filter to see rows here.
          </p>
        </div>
      ) : (
        <div className="max-h-[65vh] overflow-auto bg-[#f8fafc]">
          <table className="w-full min-w-[1480px] border-separate border-spacing-0 text-[13px]">
            <thead className="sticky top-0 z-20 text-left">
              <tr>
                <th className="sticky left-0 z-30 w-12 border-b border-r border-emerald-200 bg-emerald-50 px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                  #
                </th>
                {[
                  ["A", "Task"],
                  ["B", "Task date"],
                  ["C", "Due date"],
                  ["D", "Assignee"],
                  ["E", "Created by"],
                  ["F", "Priority"],
                  ["G", "Status"],
                  ["H", "Notes"],
                ].map(([letter, heading]) => (
                  <th
                    key={letter}
                    className="whitespace-nowrap border-b border-r border-emerald-200 bg-[#e8f3ec] px-3 py-2"
                  >
                    <span className="mr-2 text-[10px] font-bold text-emerald-700/70">{letter}</span>
                    <span className="font-semibold text-emerald-950">{heading}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={row.id}
                  className="group align-middle [&>td]:border-b [&>td]:border-r [&>td]:border-slate-200"
                >
                  <td className="sticky left-0 z-10 w-12 bg-slate-100 px-2 py-2 text-center text-xs font-medium text-slate-500 group-hover:bg-emerald-50">
                    {index + 1}
                  </td>
                  <td className="min-w-60 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Input
                      aria-label={`Task title for ${row.title}`}
                      maxLength={200}
                      value={row.title}
                      onChange={(event) => update(row, "title", event.target.value)}
                      className="h-9 min-w-56 rounded-md border-slate-200 bg-white shadow-none focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20"
                    />
                  </td>
                  <td className="w-40 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Input
                      aria-label={`Task date for ${row.title}`}
                      type="date"
                      value={row.taskDate}
                      onChange={(event) => update(row, "taskDate", event.target.value)}
                      className="h-9 min-w-36 rounded-md border-slate-200 bg-white shadow-none focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20"
                    />
                  </td>
                  <td className="w-40 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Input
                      aria-label={`Due date for ${row.title}`}
                      type="date"
                      min={row.taskDate}
                      value={row.dueDate ?? ""}
                      onChange={(event) => update(row, "dueDate", event.target.value || null)}
                      className="h-9 min-w-36 rounded-md border-slate-200 bg-white shadow-none focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20"
                    />
                  </td>
                  <td className="w-56 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Select
                      value={row.assignedTo ?? "unassigned"}
                      onValueChange={(value) =>
                        update(row, "assignedTo", value === "unassigned" ? null : value)
                      }
                    >
                      <SelectTrigger
                        aria-label={`Assignee for ${row.title}`}
                        className="h-9 rounded-md border-slate-200 bg-white shadow-none focus:ring-emerald-500/30"
                      >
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
                  <td className="w-48 bg-white px-3 py-2 text-xs font-medium text-muted-foreground group-hover:bg-emerald-50/30">
                    {creatorName(row.createdBy)}
                  </td>
                  <td className="w-36 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Select
                      value={row.priority}
                      onValueChange={(value) => {
                        if (isDailyTaskPriority(value)) update(row, "priority", value);
                      }}
                    >
                      <SelectTrigger
                        aria-label={`Priority for ${row.title}`}
                        className="h-9 rounded-md border-slate-200 bg-white shadow-none focus:ring-emerald-500/30"
                      >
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
                  <td className="w-40 bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Select
                      value={row.status}
                      onValueChange={(value) => {
                        if (isDailyTaskStatus(value)) update(row, "status", value);
                      }}
                    >
                      <SelectTrigger
                        aria-label={`Status for ${row.title}`}
                        className="h-9 rounded-md border-slate-200 bg-white shadow-none focus:ring-emerald-500/30"
                      >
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
                  <td className="w-[340px] bg-white px-2 py-2 group-hover:bg-emerald-50/30">
                    <Textarea
                      aria-label={`Notes for ${row.title}`}
                      maxLength={4000}
                      rows={2}
                      value={row.description}
                      onChange={(event) => update(row, "description", event.target.value)}
                      className="min-h-9 min-w-[320px] rounded-md border-slate-200 bg-white shadow-none focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20"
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
