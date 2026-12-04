import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Circle, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useActivity,
  useAllDocuments,
  useDocumentDrafts,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from "@/hooks/use-data";
import { syncNotifications } from "@/services/notifications";
import { DOC_ROUTES, type DocType } from "@/types";

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const documents = useAllDocuments();
  const drafts = useDocumentDrafts();
  const activity = useActivity();
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const entries = useMemo(() => notifications.data ?? [], [notifications.data]);
  const unread = useMemo(() => entries.filter((entry) => !entry.read).length, [entries]);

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

  const openEntry = (entry: (typeof entries)[number]) => {
    markRead.mutate({ id: entry.id, read: true });
    setOpen(false);
    if (entry.documentId && entry.documentType) {
      void navigate({
        to: DOC_ROUTES[entry.documentType as DocType],
        search: { id: entry.documentId },
      });
    }
  };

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
                  Invoice alerts, document activity and saved drafts.
                </DialogDescription>
              </div>
              {unread > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate(true)}
                >
                  <Check /> Mark all read
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto p-3">
            {notifications.isError ? (
              <p role="alert" className="p-5 text-sm text-destructive">
                {notifications.error.message}
              </p>
            ) : entries.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <Bell className="mx-auto mb-3 size-8 text-muted-foreground/60" />
                <p className="font-medium">You’re all caught up</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Invoice alerts and document activity will appear here.
                </p>
              </div>
            ) : (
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
                          {entry.documentId && (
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
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
