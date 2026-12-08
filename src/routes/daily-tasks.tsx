import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CheckSquare2,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock3,
  Columns3,
  FileSpreadsheet,
  ListTodo,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DailyTaskEditorDialog } from "@/components/tasks/DailyTaskEditorDialog";
import { DailyTaskSpreadsheet } from "@/components/tasks/DailyTaskSpreadsheet";
import { useAuth } from "@/hooks/auth-context";
import {
  useCompanyUsers,
  useDailyTasks,
  useDeleteDailyTask,
  useSaveDailyTask,
} from "@/hooks/use-data";
import { formatLongDate, todayIso } from "@/services/calc";
import { isDailyTaskStatus } from "@/services/dailyTasks";
import type { DailyTask, DailyTaskDraft, DailyTaskPriority, DailyTaskStatus } from "@/types";
import { DAILY_TASK_STATUSES } from "@/types";
import type { CompanyUser } from "@/services/auth";

export const Route = createFileRoute("/daily-tasks")({
  head: () => ({
    meta: [
      { title: "Daily Tasks — Document Studio" },
      { name: "description", content: "Plan, assign, and track shared company tasks." },
    ],
  }),
  component: DailyTasksPage,
});

type Scope = "today" | "upcoming" | "mine" | "all";
type ViewMode = "list" | "board" | "sheet";

const STATUS_LABELS: Record<DailyTaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

const STATUS_TRIGGER_STYLES: Record<DailyTaskStatus, string> = {
  todo: "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-500/40 dark:bg-slate-500/10 dark:text-slate-100",
  in_progress:
    "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100",
  done: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-100",
};

const PRIORITY_STYLES: Record<DailyTaskPriority, string> = {
  low: "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-200",
  normal:
    "border-sky-200 bg-sky-100 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-200",
  high: "border-orange-200 bg-orange-100 text-orange-900 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-200",
  urgent:
    "border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200",
};

function getMemberName(id: string | null, members: CompanyUser[]) {
  if (!id) return "Unassigned · open to team";
  const member = members.find((candidate) => candidate.id === id);
  return member ? member.display_name.trim() || member.email : "Former or unavailable member";
}

function getCreatorName(id: string | null, members: CompanyUser[]) {
  if (!id) return "Former member";
  const member = members.find((candidate) => candidate.id === id);
  return member ? member.display_name.trim() || member.email : "Former member";
}

function taskToDraft(task: DailyTask, updates: Partial<DailyTaskDraft> = {}): DailyTaskDraft {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    taskDate: task.taskDate,
    dueDate: task.dueDate,
    priority: task.priority,
    status: task.status,
    assignedTo: task.assignedTo,
    ...updates,
  };
}

function TaskStatusSelect({
  task,
  disabled,
  onChange,
}: {
  task: DailyTask;
  disabled: boolean;
  onChange: (task: DailyTask, status: DailyTaskStatus) => void;
}) {
  return (
    <Select
      value={task.status}
      onValueChange={(value) => {
        if (isDailyTaskStatus(value)) onChange(task, value);
      }}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={`Status for ${task.title}`}
        className={`h-9 min-w-[132px] rounded-lg border font-semibold shadow-sm ${STATUS_TRIGGER_STYLES[task.status]}`}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DAILY_TASK_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {STATUS_LABELS[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function PriorityBadge({ priority }: { priority: DailyTaskPriority }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  );
}

function isDailyTasksMigrationMissing(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /daily_tasks.*(schema cache|does not exist|not found)|could not find.*daily_tasks/i.test(
    message,
  );
}

function DailyTasksPage() {
  const { session, access } = useAuth();
  const datePickerRef = useRef<HTMLInputElement>(null);
  const tasksQuery = useDailyTasks();
  const usersQuery = useCompanyUsers();
  const saveTask = useSaveDailyTask();
  const deleteTask = useDeleteDailyTask();
  const [scope, setScope] = useState<Scope>("today");
  const [view, setView] = useState<ViewMode>("list");
  const [search, setSearch] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyTask | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<DailyTask | null>(null);
  const [selectedDate, setSelectedDate] = useState(todayIso());

  const today = todayIso();
  const tasks = tasksQuery.data ?? [];
  const members = (usersQuery.data ?? []).filter((user) => user.approval_status === "approved");
  const selectedTasks = tasks.filter((task) => task.taskDate === selectedDate);
  const openToday = selectedTasks.filter((task) => task.status !== "done").length;
  const inProgressToday = selectedTasks.filter((task) => task.status === "in_progress").length;
  const completedToday = selectedTasks.filter((task) => task.status === "done").length;
  const [selectedYear, selectedMonth, selectedDay] = selectedDate.split("-").map(Number);
  const selectedDateLabel =
    selectedYear && selectedMonth && selectedDay
      ? new Date(selectedYear, selectedMonth - 1, selectedDay).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : selectedDate;
  const unassignedOpen = tasks.filter((task) => !task.assignedTo && task.status !== "done").length;
  const overdueCount = tasks.filter(
    (task) => task.dueDate !== null && task.dueDate < today && task.status !== "done",
  ).length;
  const visibleTasks = tasks
    .filter((task) => {
      if (scope === "today") return task.taskDate === selectedDate;
      if (scope === "upcoming") return task.taskDate > today && task.status !== "done";
      if (scope === "mine") return task.assignedTo === session?.user.id;
      return true;
    })
    .filter((task) => {
      const query = search.trim().toLocaleLowerCase();
      if (!query) return true;
      return (
        task.title.toLocaleLowerCase().includes(query) ||
        task.description.toLocaleLowerCase().includes(query) ||
        getMemberName(task.assignedTo, members).toLocaleLowerCase().includes(query)
      );
    });

  const reportError = (error: unknown, fallback: string) =>
    toast.error(error instanceof Error ? error.message : fallback);

  const handleSaveTask = (draft: DailyTaskDraft) => {
    saveTask.mutate(draft, {
      onSuccess: () => {
        if (draft.id) toast.success("Task updated for the team.");
        setEditorOpen(false);
        setEditingTask(null);
      },
      onError: (error) => reportError(error, "The task could not be saved."),
    });
  };

  const handleStatusChange = (task: DailyTask, status: DailyTaskStatus) => {
    saveTask.mutate(taskToDraft(task, { status }), {
      onSuccess: () => toast.success(`Task marked ${STATUS_LABELS[status].toLowerCase()}.`),
      onError: (error) => reportError(error, "The task status could not be updated."),
    });
  };

  const openNewTask = () => {
    setEditingTask(null);
    setEditorOpen(true);
  };

  const openEditTask = (task: DailyTask) => {
    setEditingTask(task);
    setEditorOpen(true);
  };

  const canDelete = (task: DailyTask) =>
    task.createdBy === session?.user.id || access?.role === "admin";

  const confirmDelete = () => {
    if (!taskToDelete) return;
    deleteTask.mutate(taskToDelete.id, {
      onSuccess: () => {
        toast.success("Task deleted.");
        setTaskToDelete(null);
      },
      onError: (error) => reportError(error, "The task could not be deleted."),
    });
  };

  const taskViews = [
    { key: "list" as const, label: "List", icon: ListTodo },
    { key: "board" as const, label: "Board", icon: Columns3 },
    { key: "sheet" as const, label: "Spreadsheet", icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-5">
          <div
            className={`grid size-[88px] shrink-0 place-items-center rounded-[20px] text-white shadow-[0_14px_28px_-16px_rgba(37,99,235,0.8)] ${
              view === "sheet"
                ? "bg-gradient-to-br from-emerald-500 to-green-700"
                : "bg-gradient-to-br from-sky-500 to-blue-700"
            }`}
          >
            {view === "sheet" ? (
              <FileSpreadsheet className="size-11" strokeWidth={2.2} />
            ) : (
              <CheckSquare2 className="size-11" strokeWidth={2.5} />
            )}
          </div>
          <div className="pt-1">
            <h1 className="text-[46px] font-bold leading-[1.05] tracking-tight text-navy">
              {view === "sheet" ? "Team Spreadsheet" : "Daily Tasks"}
            </h1>
            <p className="mt-3 text-base font-medium text-navy/80">
              {view === "sheet"
                ? "A simple shared sheet for the team's daily work."
                : "Stay on track with your daily tasks and keep your workflow organized."}
            </p>
          </div>
        </div>
        {view !== "sheet" && (
          <div className="flex flex-col items-end gap-3">
            <Button
              type="button"
              onClick={openNewTask}
              className="h-12 min-w-[176px] rounded-xl bg-blue-600 px-5 text-base font-semibold text-white shadow-[0_10px_24px_-12px_rgba(37,99,235,0.8)] hover:bg-blue-700"
            >
              <Plus className="size-5" /> New Task
            </Button>
            <div className="relative">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const picker = datePickerRef.current;
                  if (!picker) return;
                  if (typeof picker.showPicker === "function") picker.showPicker();
                  else {
                    picker.focus();
                    picker.click();
                  }
                }}
                className="h-11 min-w-[252px] gap-2 rounded-xl border-slate-200 bg-card px-4 text-sm font-semibold text-navy shadow-sm hover:bg-slate-50"
              >
                <CalendarDays className="size-4" />
                <span>
                  {selectedDate === today ? `Today – ${selectedDateLabel}` : selectedDateLabel}
                </span>
                <ChevronDown className="size-4" />
              </Button>
              <input
                ref={datePickerRef}
                type="date"
                aria-hidden="true"
                tabIndex={-1}
                value={selectedDate}
                onChange={(event) => {
                  setSelectedDate(event.target.value);
                  setScope("today");
                }}
                className="pointer-events-none absolute left-1/2 top-1/2 h-px w-px -translate-x-1/2 -translate-y-1/2 opacity-0"
              />
            </div>
          </div>
        )}
      </div>

      {view !== "sheet" && (
        <div className="grid gap-3 md:grid-cols-2">
          {[
            {
              label: "Open today",
              value: openToday,
              icon: Circle,
              surface: "border-slate-100 bg-white border-l-[6px] border-l-orange-500",
              iconStyle: "bg-orange-100 text-orange-500",
              arrowStyle: "bg-orange-100 text-orange-500",
              action: () => setScope("today"),
            },
            {
              label: "In progress",
              value: inProgressToday,
              icon: Clock3,
              surface: "border-slate-100 bg-white border-l-[6px] border-l-blue-500",
              iconStyle: "bg-blue-100 text-blue-600",
              arrowStyle: "bg-blue-100 text-blue-600",
              action: () => {
                setScope("all");
                setView("board");
              },
            },
            {
              label: "Completed today",
              value: completedToday,
              icon: CheckCircle2,
              surface: "border-slate-100 bg-white border-l-[6px] border-l-emerald-400",
              iconStyle: "bg-emerald-100 text-emerald-500",
              arrowStyle: "bg-emerald-100 text-emerald-500",
              action: () => {
                setScope("today");
                setView("board");
              },
            },
            {
              label: "Open to everyone",
              value: unassignedOpen,
              icon: Users,
              surface: "border-slate-100 bg-white border-l-[6px] border-l-violet-500",
              iconStyle: "bg-violet-100 text-violet-600",
              arrowStyle: "bg-violet-100 text-violet-600",
              action: () => setScope("all"),
            },
            {
              label: "Overdue",
              value: overdueCount,
              icon: Clock3,
              surface: "border-slate-100 bg-white border-l-[6px] border-l-pink-500",
              iconStyle: "bg-pink-100 text-pink-600",
              arrowStyle: "bg-pink-100 text-pink-600",
              action: () => setScope("all"),
            },
          ].map((metric) => (
            <button
              key={metric.label}
              type="button"
              onClick={metric.action}
              className={`flex h-[64px] items-center gap-3 rounded-xl border px-3 text-left shadow-[0_8px_24px_-18px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 hover:shadow-md ${metric.surface}`}
            >
              <span
                className={`grid size-[40px] shrink-0 place-items-center rounded-[12px] ${metric.iconStyle}`}
              >
                <metric.icon className="size-5" strokeWidth={2.1} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold leading-tight text-navy">
                  {metric.label}
                </span>
                <span className="mt-0.5 block text-[26px] font-bold leading-none text-navy">
                  {tasksQuery.isPending || tasksQuery.isError ? "—" : metric.value}
                </span>
              </span>
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-full ${metric.arrowStyle}`}
              >
                <ArrowRight className="size-4" strokeWidth={2.2} />
              </span>
            </button>
          ))}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_18px_45px_-34px_rgba(15,23,42,0.55)]">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="h-7 w-1.5 rounded-full bg-orange-500" />
            <div>
              <h2 className="text-base font-bold uppercase tracking-[0.08em] text-navy">
                {view === "sheet" ? "Team Spreadsheet" : "Team Task Workspace"}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {view === "sheet"
                  ? "Your team's shared workbook"
                  : `${visibleTasks.length} task${visibleTasks.length === 1 ? "" : "s"} in this view`}
              </p>
            </div>
          </div>
          {view !== "sheet" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void tasksQuery.refetch()}
              disabled={tasksQuery.isFetching}
              className="h-10 rounded-xl border-slate-200 bg-white px-3.5 shadow-sm"
            >
              <RefreshCw className={tasksQuery.isFetching ? "animate-spin" : ""} />
              Refresh
            </Button>
          )}
        </header>

        <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {view !== "sheet" && (
              <div className="flex flex-wrap gap-2" aria-label="Task date filters">
                {[
                  { key: "today" as const, label: "Today" },
                  { key: "upcoming" as const, label: "Upcoming" },
                  { key: "mine" as const, label: "Assigned to me" },
                  { key: "all" as const, label: "All tasks" },
                ].map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    size="sm"
                    variant={scope === item.key ? "default" : "outline"}
                    onClick={() => setScope(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {view !== "sheet" && (
                <label className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Search tasks"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search tasks or people"
                    className="h-9 w-56 pl-9"
                  />
                </label>
              )}
              <div className="flex rounded-lg border border-border bg-muted/40 p-1">
                {taskViews.map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    size="sm"
                    variant={view === item.key ? "default" : "ghost"}
                    onClick={() => setView(item.key)}
                    aria-pressed={view === item.key}
                    className="h-8 px-2.5"
                  >
                    <item.icon className="size-4" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </Button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-5">
          {view === "sheet" ? (
            <DailyTaskSpreadsheet companyId={access?.companyId} userId={session?.user.id} />
          ) : (
            <>
              {usersQuery.isError && (
                <p
                  role="alert"
                  className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
                >
                  Team member names could not be loaded. Tasks remain available, but assignment
                  options are temporarily unavailable.
                </p>
              )}

              {tasksQuery.isPending ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Loading shared tasks…
                </p>
              ) : tasksQuery.isError ? (
                <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-400/30 dark:bg-rose-400/10">
                  <p className="font-semibold text-rose-950 dark:text-rose-100">
                    The shared task list could not be loaded.
                  </p>
                  {isDailyTasksMigrationMissing(tasksQuery.error) ? (
                    <p className="text-sm text-rose-900 dark:text-rose-200">
                      Apply the approved{" "}
                      <code className="rounded bg-background/70 px-1.5 py-0.5">
                        20261208163000_daily_tasks.sql
                      </code>{" "}
                      migration to the configured standalone Supabase project, then retry. The
                      migration has not been run automatically.
                    </p>
                  ) : (
                    <p className="text-sm text-rose-900 dark:text-rose-200">
                      Check your connection and approved company access, then try again.
                    </p>
                  )}
                  <p role="alert" className="text-sm text-rose-900 dark:text-rose-200">
                    {tasksQuery.error.message}
                  </p>
                  <Button type="button" variant="outline" onClick={() => void tasksQuery.refetch()}>
                    Try again
                  </Button>
                </div>
              ) : visibleTasks.length === 0 ? (
                <div className="relative overflow-hidden rounded-2xl border border-dashed border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/40 px-6 py-14 text-center">
                  <div className="absolute -right-16 -top-16 size-40 rounded-full bg-blue-100/60 blur-2xl" />
                  <div className="relative">
                    <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-white text-blue-600 shadow-[0_12px_30px_-16px_rgba(37,99,235,0.65)]">
                      {search ? <Search className="size-7" /> : <CheckSquare2 className="size-8" />}
                    </span>
                    <h3 className="mt-5 text-lg font-bold text-navy">
                      {search ? "No matching tasks" : "Your workspace is ready"}
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                      {search
                        ? "Try another title, assignee, or note."
                        : scope === "today"
                          ? "No tasks are planned for this date. Add a task or leave it open for the team."
                          : scope === "upcoming"
                            ? "There are no upcoming open tasks."
                            : scope === "mine"
                              ? "You do not have any tasks assigned to you."
                              : "Create the first task and give the whole team a clear next step."}
                    </p>
                    {!search && (
                      <Button type="button" onClick={openNewTask} className="mt-5 rounded-xl">
                        <Plus /> Create task
                      </Button>
                    )}
                  </div>
                </div>
              ) : view === "board" ? (
                <div className="grid gap-4 xl:grid-cols-3">
                  {DAILY_TASK_STATUSES.map((status) => {
                    const statusTasks = visibleTasks.filter((task) => task.status === status);
                    const columnStyle =
                      status === "todo"
                        ? "border-slate-300 bg-gradient-to-b from-slate-100 to-slate-50"
                        : status === "in_progress"
                          ? "border-blue-300 bg-gradient-to-b from-blue-100 to-blue-50"
                          : "border-emerald-300 bg-gradient-to-b from-emerald-100 to-emerald-50";
                    const columnHeaderStyle =
                      status === "todo"
                        ? "bg-slate-800"
                        : status === "in_progress"
                          ? "bg-blue-700"
                          : "bg-emerald-700";
                    const columnIcon =
                      status === "todo" ? Circle : status === "in_progress" ? Clock3 : CheckCircle2;
                    const columnAccent =
                      status === "todo"
                        ? "before:bg-slate-600"
                        : status === "in_progress"
                          ? "before:bg-blue-600"
                          : "before:bg-emerald-600";
                    return (
                      <section
                        key={status}
                        className={`relative min-h-64 overflow-hidden rounded-2xl border shadow-[0_14px_32px_-22px_rgba(15,23,42,0.4)] before:absolute before:left-0 before:right-0 before:top-0 before:h-1.5 ${columnAccent} ${columnStyle}`}
                        aria-label={`${STATUS_LABELS[status]} tasks`}
                      >
                        <header
                          className={`flex items-center justify-between border-b border-white/20 px-4 pb-3.5 pt-5 text-white ${columnHeaderStyle}`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="grid size-9 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/15">
                              <columnIcon className="size-[18px]" strokeWidth={2.2} />
                            </span>
                            <div>
                              <h3 className="font-bold leading-tight">{STATUS_LABELS[status]}</h3>
                              <p className="mt-1 text-[11px] text-white/75">
                                {statusTasks.length === 1
                                  ? "1 task"
                                  : `${statusTasks.length} tasks`}
                              </p>
                            </div>
                          </div>
                          <span className="grid size-8 place-items-center rounded-full bg-white text-xs font-bold text-navy shadow-sm">
                            {statusTasks.length}
                          </span>
                        </header>
                        <div className="min-h-52 space-y-3 p-3">
                          {statusTasks.length === 0 ? (
                            <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/80 px-4 py-7 text-center shadow-sm">
                              <span
                                className={`grid size-10 place-items-center rounded-xl ${
                                  status === "todo"
                                    ? "bg-slate-200 text-slate-600"
                                    : status === "in_progress"
                                      ? "bg-blue-100 text-blue-700"
                                      : "bg-emerald-100 text-emerald-700"
                                }`}
                              >
                                <columnIcon className="size-5" />
                              </span>
                              <p className="mt-3 text-xs font-semibold text-slate-600">
                                Nothing here yet
                              </p>
                              <p className="mt-1 max-w-[190px] text-[11px] leading-5 text-muted-foreground">
                                {status === "todo"
                                  ? "New tasks will appear in this column."
                                  : status === "in_progress"
                                    ? "Tasks being worked on will show here."
                                    : "Finished tasks will be collected here."}
                              </p>
                            </div>
                          ) : (
                            statusTasks.map((task) => {
                              const assignee = getMemberName(task.assignedTo, members);
                              const initials = task.assignedTo
                                ? assignee
                                    .split(/\s+/)
                                    .filter(Boolean)
                                    .slice(0, 2)
                                    .map((part) => part[0] ?? "")
                                    .join("")
                                    .toUpperCase()
                                : "OT";
                              const overdue =
                                task.dueDate !== null &&
                                task.dueDate < today &&
                                task.status !== "done";
                              return (
                                <article
                                  key={task.id}
                                  className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_8px_24px_-20px_rgba(15,23,42,0.65)] transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_16px_28px_-18px_rgba(37,99,235,0.3)]"
                                >
                                  <span
                                    className={`absolute left-0 top-0 h-full w-1 ${
                                      task.priority === "urgent"
                                        ? "bg-rose-500"
                                        : task.priority === "high"
                                          ? "bg-orange-500"
                                          : task.priority === "normal"
                                            ? "bg-sky-500"
                                            : "bg-slate-400"
                                    }`}
                                  />
                                  <div className="p-4 pl-5">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                                          Task
                                        </p>
                                        <h4 className="break-words text-[15px] font-bold leading-snug text-navy">
                                          {task.title}
                                        </h4>
                                      </div>
                                      <PriorityBadge priority={task.priority} />
                                    </div>
                                    <p className="mt-2 min-h-5 line-clamp-2 text-xs leading-5 text-slate-700">
                                      {task.description || "No additional details"}
                                    </p>

                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-100">
                                        <CalendarDays className="size-3.5 text-slate-400" />
                                        {formatLongDate(task.taskDate)}
                                      </span>
                                      {task.dueDate && (
                                        <span
                                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ring-1 ${
                                            overdue
                                              ? "bg-rose-50 text-rose-700 ring-rose-100"
                                              : "bg-blue-50 text-blue-700 ring-blue-100"
                                          }`}
                                        >
                                          <Clock3 className="size-3.5" />
                                          {overdue ? "Overdue · " : "Due · "}
                                          {formatLongDate(task.dueDate)}
                                        </span>
                                      )}
                                    </div>

                                    <div className="mt-4 border-t border-slate-100 pt-3">
                                      <TaskStatusSelect
                                        task={task}
                                        disabled={saveTask.isPending}
                                        onChange={handleStatusChange}
                                      />
                                      <div className="mt-3 flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2">
                                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-700 ring-2 ring-white">
                                            {initials || "?"}
                                          </span>
                                          <span className="min-w-0">
                                            <span className="block truncate text-xs font-semibold text-navy">
                                              {assignee}
                                            </span>
                                            <span className="block truncate text-[10px] text-muted-foreground">
                                              Created by {getCreatorName(task.createdBy, members)}
                                            </span>
                                          </span>
                                        </div>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          onClick={() => openEditTask(task)}
                                          aria-label={`Edit ${task.title}`}
                                          className="size-8 shrink-0 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                                        >
                                          <Pencil className="size-4" />
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                </article>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-3">
                  {visibleTasks.map((task) => {
                    const overdue =
                      task.dueDate !== null && task.dueDate < today && task.status !== "done";
                    return (
                      <article
                        key={task.id}
                        className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_12px_35px_-28px_rgba(15,23,42,0.6)] transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_18px_38px_-24px_rgba(37,99,235,0.28)]"
                      >
                        <span
                          className={`absolute bottom-0 left-0 top-0 w-1 ${
                            task.status === "done"
                              ? "bg-emerald-500"
                              : task.status === "in_progress"
                                ? "bg-blue-500"
                                : overdue
                                  ? "bg-rose-500"
                                  : "bg-slate-300"
                          }`}
                        />
                        <div className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(260px,1fr)_190px_190px_150px_auto] lg:items-center">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              {task.status === "done" ? (
                                <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />
                              ) : task.status === "in_progress" ? (
                                <Clock3 className="size-5 shrink-0 text-blue-500" />
                              ) : (
                                <Circle className="size-5 shrink-0 text-slate-400" />
                              )}
                              <h3 className="truncate font-bold text-navy">{task.title}</h3>
                            </div>
                            <p className="mt-1.5 line-clamp-1 pl-7 text-sm text-muted-foreground">
                              {task.description || "No notes added"}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 text-sm text-navy">
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500">
                              <CalendarDays className="size-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Due date
                              </span>
                              <span
                                className={`block truncate text-xs font-bold ${overdue ? "text-rose-600" : ""}`}
                              >
                                {task.dueDate ? formatLongDate(task.dueDate) : "No due date"}
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-600">
                              <Users className="size-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                Assignee
                              </span>
                              <span className="block truncate text-xs font-bold text-navy">
                                {getMemberName(task.assignedTo, members)}
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <PriorityBadge priority={task.priority} />
                            {overdue && (
                              <span className="rounded-full bg-rose-100 px-2 py-1 text-[10px] font-bold uppercase text-rose-600">
                                Overdue
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-1">
                            <TaskStatusSelect
                              task={task}
                              disabled={saveTask.isPending}
                              onChange={handleStatusChange}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditTask(task)}
                              aria-label={`Edit ${task.title}`}
                              className="rounded-xl"
                            >
                              <Pencil />
                            </Button>
                            {canDelete(task) && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => setTaskToDelete(task)}
                                aria-label={`Delete ${task.title}`}
                              >
                                <Trash2 />
                              </Button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <DailyTaskEditorDialog
        open={editorOpen}
        task={editingTask}
        members={members}
        isSaving={saveTask.isPending}
        onOpenChange={setEditorOpen}
        onSave={handleSaveTask}
      />

      <AlertDialog
        open={Boolean(taskToDelete)}
        onOpenChange={(open) => {
          if (!open && !deleteTask.isPending) setTaskToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              “{taskToDelete?.title}” will be removed for every member of the company. This cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTask.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteTask.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              <Trash2 />
              {deleteTask.isPending ? "Deleting…" : "Delete task"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
