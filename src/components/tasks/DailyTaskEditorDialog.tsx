import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CompanyUser } from "@/services/auth";
import {
  DAILY_TASK_PRIORITIES,
  DAILY_TASK_STATUSES,
  type DailyTask,
  type DailyTaskDraft,
} from "@/types";
import { isDailyTaskPriority, isDailyTaskStatus } from "@/services/dailyTasks";
import { todayIso } from "@/services/calc";

type Props = {
  open: boolean;
  task: DailyTask | null;
  members: CompanyUser[];
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (draft: DailyTaskDraft) => void;
};

function draftFromTask(task: DailyTask | null): DailyTaskDraft {
  return task
    ? {
        id: task.id,
        title: task.title,
        description: task.description,
        taskDate: task.taskDate,
        dueDate: task.dueDate,
        priority: task.priority,
        status: task.status,
        assignedTo: task.assignedTo,
      }
    : {
        title: "",
        description: "",
        taskDate: todayIso(),
        dueDate: null,
        priority: "normal",
        status: "todo",
        assignedTo: null,
      };
}

function memberLabel(member: CompanyUser) {
  return member.display_name.trim() || member.email;
}

export function DailyTaskEditorDialog({
  open,
  task,
  members,
  isSaving,
  onOpenChange,
  onSave,
}: Props) {
  const [draft, setDraft] = useState<DailyTaskDraft>(() => draftFromTask(task));

  useEffect(() => {
    if (open) setDraft(draftFromTask(task));
  }, [open, task]);

  const update = <K extends keyof DailyTaskDraft>(key: K, value: DailyTaskDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(draft);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "Create a team task"}</DialogTitle>
          <DialogDescription>
            Every approved team member can see this task. Leave the assignee blank to keep it open
            for anyone to pick up.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Task title</span>
            <Input
              autoFocus
              maxLength={200}
              required
              value={draft.title}
              onChange={(event) => update("title", event.target.value)}
              placeholder="What needs to be done?"
            />
          </label>

          <label className="block space-y-1.5 text-sm font-medium">
            <span>Notes</span>
            <Textarea
              maxLength={4000}
              value={draft.description}
              onChange={(event) => update("description", event.target.value)}
              placeholder="Add context, links, or instructions for the team."
              rows={3}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Task date</span>
              <Input
                type="date"
                required
                value={draft.taskDate}
                onChange={(event) => update("taskDate", event.target.value)}
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>
                Due date <span className="font-normal text-muted-foreground">optional</span>
              </span>
              <Input
                type="date"
                min={draft.taskDate}
                value={draft.dueDate ?? ""}
                onChange={(event) => update("dueDate", event.target.value || null)}
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Priority</span>
              <Select
                value={draft.priority}
                onValueChange={(value) => {
                  if (isDailyTaskPriority(value)) update("priority", value);
                }}
              >
                <SelectTrigger aria-label="Task priority">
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
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Status</span>
              <Select
                value={draft.status}
                onValueChange={(value) => {
                  if (isDailyTaskStatus(value)) update("status", value);
                }}
              >
                <SelectTrigger aria-label="Task status">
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
            </label>
            <label className="block space-y-1.5 text-sm font-medium sm:col-span-2">
              <span>Assign to</span>
              <Select
                value={draft.assignedTo ?? "unassigned"}
                onValueChange={(value) =>
                  update("assignedTo", value === "unassigned" ? null : value)
                }
              >
                <SelectTrigger aria-label="Task assignee">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">
                    <span className="inline-flex items-center gap-2">
                      <CalendarDays className="size-4 text-muted-foreground" />
                      Unassigned · visible to everyone
                    </span>
                  </SelectItem>
                  {draft.assignedTo &&
                    !members.some((member) => member.id === draft.assignedTo) && (
                      <SelectItem value={draft.assignedTo}>Former or unavailable member</SelectItem>
                    )}
                  {members.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {memberLabel(member)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving…" : task ? "Save changes" : "Create task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
