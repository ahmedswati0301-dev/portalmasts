import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Shield, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/auth-context";
import {
  listCompanyUsers,
  manageCompanyUser,
  type CompanyRole,
  type CompanyUser,
} from "@/services/auth";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Team — Document Studio" },
      { name: "description", content: "View company members and manage account access." },
      { property: "og:title", content: "Team — Document Studio" },
      { property: "og:description", content: "View company members and manage account access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  const { session, access } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = access?.role === "admin";
  const users = useQuery({
    queryKey: ["company-users"],
    queryFn: listCompanyUsers,
  });
  const action = useMutation({
    mutationFn: ({
      userId,
      action: actionName,
      role,
    }: {
      userId: string;
      action: "approve" | "reject" | "suspend" | "reactivate" | "set_role";
      role?: CompanyRole;
    }) => manageCompanyUser(userId, actionName, role),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["company-users"] });
      toast.success("Account access updated.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Access update failed."),
  });

  const currentUserId = session?.user.id;
  const pending = (users.data ?? []).filter((user) => user.approval_status === "pending");
  const members = (users.data ?? []).filter((user) => user.approval_status !== "pending");

  const runAction = (
    user: CompanyUser,
    actionName: "approve" | "reject" | "suspend" | "reactivate" | "set_role",
    role?: CompanyRole,
  ) => action.mutate({ userId: user.id, action: actionName, ...(role ? { role } : {}) });

  const memberEntry = (user: CompanyUser) => {
    const self = user.id === currentUserId;
    return (
      <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-navy">
              {user.display_name || user.email}
              {self ? " (you)" : ""}
            </p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-sm bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground">
            {user.approval_status}
          </span>
          {user.role && (
            <span className="inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-xs font-medium">
              <Shield className="size-3" aria-hidden="true" />
              {user.role}
            </span>
          )}
          {isAdmin && !self && user.approval_status === "approved" && (
            <>
              <Select
                value={user.role ?? "member"}
                onValueChange={(role) =>
                  runAction(user, "set_role", role === "admin" ? "admin" : "member")
                }
                disabled={action.isPending}
              >
                <SelectTrigger aria-label={`Role for ${user.email}`} className="h-8 w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="member">Member</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={action.isPending}
                onClick={() => runAction(user, "suspend")}
              >
                Suspend
              </Button>
            </>
          )}
          {isAdmin && !self && user.approval_status === "suspended" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={action.isPending}
              onClick={() => runAction(user, "reactivate")}
            >
              Reactivate
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <PageTitle icon={UserRound}>Team</PageTitle>
      <p className="max-w-2xl text-sm text-muted-foreground">
        Approved company members share the same documents. Account approval and role changes are
        restricted to administrators.
      </p>

      {users.isPending ? (
        <SectionCard title="Company accounts">
          <p className="text-sm text-muted-foreground">Loading company members…</p>
        </SectionCard>
      ) : users.isError ? (
        <SectionCard title="Company accounts">
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {users.error.message}
            </p>
            <Button type="button" variant="outline" onClick={() => void users.refetch()}>
              Try again
            </Button>
          </div>
        </SectionCard>
      ) : (
        <>
          {isAdmin && (
            <SectionCard title={`Signup requests (${pending.length})`}>
              {pending.length === 0 ? (
                <EmptyState>No pending signup requests.</EmptyState>
              ) : (
                <ul className="divide-y divide-border">
                  {pending.map((user) => (
                    <li
                      key={user.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy">
                          {user.display_name || user.email}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={action.isPending}
                          onClick={() => runAction(user, "approve")}
                        >
                          <Check /> Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={action.isPending}
                          onClick={() => runAction(user, "reject")}
                        >
                          <X /> Reject
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          )}
          <SectionCard
            title={isAdmin ? `Company accounts (${members.length})` : `Members (${members.length})`}
          >
            {members.length === 0 ? (
              <EmptyState>No company members yet.</EmptyState>
            ) : (
              <ul className="divide-y divide-border">{members.map(memberEntry)}</ul>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
