import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  Circle,
  ExternalLink,
  ListTodo,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatLongDate } from "@/services/calc";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DAILY_TASKS_QUERY_KEY,
  dailyTaskNotificationsQueryKey,
  useActivity,
  useAllDocuments,
  useDailyTaskNotifications,
  useDocumentDrafts,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-data";
import { useAuth } from "@/hooks/auth-context";
import {
  DAILY_TASK_NOTIFICATION_ID_PREFIX,
  subscribeToDailyTaskRealtime,
  toAppNotification,
} from "@/services/dailyTaskNotifications";
import { syncNotifications } from "@/services/notifications";
import type { AppNotification } from "@/types";
import { DOC_ROUTES, type DocType } from "@/types";

function isDailyTaskNotificationsMigrationMissing(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /daily_task_notifications.*(schema cache|does not exist|not found)|could not find.*daily_task_notifications/i.test(
    message,
  );
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const { session } = useAuth();
  const userId = session?.user.id;
  const documents = useAllDocuments();
  const drafts = useDocumentDrafts();
  const activity = useActivity();
  const notifications = useNotifications();
  const taskNotifications = useDailyTaskNotifications(userId);
  const markRead = useMarkNotificationRead();
  const markNotificationRead = markRead.mutate;
  const markAllRead = useMarkAllNotificationsRead();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const entries = useMemo(
    () =>
      [...(notifications.data ?? []), ...(taskNotifications.data ?? [])].sort((a, b) =>
        b.at.localeCompare(a.at),
      ),
    [notifications.data, taskNotifications.data],
  );
  const unread = useMemo(() => entries.filter((entry) => !entry.read).length, [entries]);
  const hasUnreadDailyTasks = taskNotifications.data?.some((entry) => !entry.read) ?? false;

  const openEntry = useCallback(
    (entry: AppNotification) => {
      markNotificationRead(
        { id: entry.id, read: true },
        {
          onError: (error) =>
            toast.error(
              error instanceof Error ? error.message : "The notification could not be marked read.",
            ),
        },
      );
      setOpen(false);
      if (entry.id.startsWith(DAILY_TASK_NOTIFICATION_ID_PREFIX)) {
        void navigate({ to: "/daily-tasks" });
        return;
      }
      if (entry.documentId && entry.documentType) {
        void navigate({
          to: DOC_ROUTES[entry.documentType as DocType],
          search: { id: entry.documentId },
        });
      }
    },
    [markNotificationRead, navigate],
  );

  useEffect(() => {
    if (!documents.data || !drafts.data || !activity.data) return;
    void syncNotifications(documents.data, drafts.data, activity.data)
      .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
      .catch((error: unknown) =>
        toast.error(
          error instanceof Error ? error.message : "Notifications could not be refreshed.",
        ),
      );
  }, [documents.data, drafts.data, activity.data, queryClient]);

  useEffect(() => {
    if (!userId) return;
    let hasSubscribed = false;
    let connectionLost = false;
    let hasShownRealtimeError = false;
    let taskRefreshTimer: ReturnType<typeof setTimeout> | undefined;

    const channel = subscribeToDailyTaskRealtime(
      userId,
      (notification) => {
        const entry = toAppNotification(notification);
        let isNew = false;
        queryClient.setQueryData<AppNotification[]>(
          dailyTaskNotificationsQueryKey(userId),
          (current) => {
            if (current?.some((item) => item.id === entry.id)) return current;
            isNew = true;
            return [entry, ...(current ?? [])].sort((a, b) => b.at.localeCompare(a.at));
          },
        );
        if (isNew && notification.createdBy !== userId) {
          toast.custom(
            (toastId) => (
              <div
                role="status"
                className="pointer-events-auto w-[min(390px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_70px_-24px_rgba(15,23,42,0.55)]"
              >
                <div className="h-1 bg-gradient-to-r from-blue-600 via-sky-400 to-emerald-400" />
                <div className="flex items-start gap-3 p-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-900/20">
                    <ListTodo className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700">
                          New team task
                        </p>
                        <p className="mt-1 break-words text-sm font-bold leading-5 text-slate-900">
                          {notification.taskTitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss task notification"
                        className="grid size-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        onClick={() => toast.dismiss(toastId)}
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <CalendarDays className="size-3.5" />
                      Added by {notification.createdByName} ·{" "}
                      {formatLongDate(notification.taskDate)}
                    </p>
                    <button
                      type="button"
                      className="mt-3 inline-flex h-8 items-center gap-2 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-blue-700"
                      onClick={() => {
                        toast.dismiss(toastId);
                        openEntry(entry);
                      }}
                    >
                      View task <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ),
            { duration: 7000, position: "top-right" },
          );
        }
      },
      () => {
        if (taskRefreshTimer) clearTimeout(taskRefreshTimer);
        taskRefreshTimer = setTimeout(() => {
          void queryClient.invalidateQueries({
            queryKey: DAILY_TASKS_QUERY_KEY,
            refetchType: "active",
          });
        }, 200);
      },
      (status) => {
        if (status === "SUBSCRIBED") {
          if (connectionLost) {
            void queryClient.invalidateQueries({
              queryKey: dailyTaskNotificationsQueryKey(userId),
            });
            void queryClient.invalidateQueries({
              queryKey: DAILY_TASKS_QUERY_KEY,
              refetchType: "active",
            });
          }
          hasSubscribed = true;
          connectionLost = false;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          connectionLost = hasSubscribed;
          if (!hasShownRealtimeError) {
            toast.error("Live task notifications are temporarily unavailable.");
            hasShownRealtimeError = true;
          }
        }
      },
    );

    return () => {
      if (taskRefreshTimer) clearTimeout(taskRefreshTimer);
      void channel.unsubscribe();
    };
  }, [openEntry, queryClient, userId]);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        className="relative shrink-0 text-navy-foreground hover:bg-white/10 hover:text-white"
        onClick={() => setOpen(true)}
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[82vh] overflow-hidden p-0 sm:max-w-xl">
          <DialogHeader className="border-b px-6 py-5 pr-12">
            <div className="flex items-center justify-between gap-3">
              <div>
                <DialogTitle>Notifications</DialogTitle>
                <DialogDescription className="mt-1">
                  Invoice alerts, document activity, and new team tasks.
                </DialogDescription>
              </div>
              {unread > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={markAllRead.isPending}
                  onClick={() =>
                    markAllRead.mutate(
                      {
                        read: true,
                        includeDailyTaskNotifications: hasUnreadDailyTasks,
                      },
                      {
                        onError: (error) =>
                          toast.error(
                            error instanceof Error
                              ? error.message
                              : "Notifications could not be marked as read.",
                          ),
                      },
                    )
                  }
                >
                  <Check /> Mark all read
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-3">
            {notifications.isError && (
              <p role="alert" className="p-5 text-sm text-destructive">
                {notifications.error.message}
              </p>
            )}
            {taskNotifications.isError && (
              <div
                role="alert"
                className="m-2 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
                  <Bell className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {isDailyTaskNotificationsMigrationMissing(taskNotifications.error)
                      ? "Team task notifications need setup"
                      : "Team task notifications couldn’t load"}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-amber-900/80">
                    {isDailyTaskNotificationsMigrationMissing(taskNotifications.error)
                      ? "Apply 20261208190000_daily_task_notifications.sql to the configured Supabase project. It has not been run automatically."
                      : "Check the connection and your company access, then try again."}
                  </p>
                  {!isDailyTaskNotificationsMigrationMissing(taskNotifications.error) && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer font-medium">Technical details</summary>
                      <p className="mt-1 break-words">{taskNotifications.error.message}</p>
                    </details>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3 h-8 border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                    onClick={() => void taskNotifications.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              </div>
            )}
            {entries.length === 0 && !notifications.isError && !taskNotifications.isError ? (
              <div className="px-5 py-12 text-center">
                <Bell className="mx-auto mb-3 size-8 text-muted-foreground/60" />
                <p className="font-medium">You’re all caught up</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Invoice alerts, document activity, and new team tasks will appear here.
                </p>
              </div>
            ) : entries.length > 0 ? (
              <ul className="space-y-1">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 rounded-md p-3 text-left transition hover:bg-accent"
                      onClick={() => openEntry(entry)}
                    >
                      {entry.read ? (
                        <Circle className="mt-1 size-4 shrink-0 text-muted-foreground/40" />
                      ) : (
                        <Circle className="mt-1 size-4 shrink-0 fill-primary text-primary" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-3">
                          <span className="font-semibold">{entry.title}</span>
                          {(entry.documentId || entry.taskId) && (
                            <ExternalLink className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                          )}
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {entry.description}
                        </span>
                        <time className="mt-1 block text-xs text-muted-foreground/80">
                          {new Date(entry.at).toLocaleString()}
                        </time>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
