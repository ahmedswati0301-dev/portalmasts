import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { EmptyState, Field, PageTitle, SectionCard } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRemoveTeamMember, useSaveTeamMember, useTeam } from "@/hooks/use-data";
import type { TeamMember } from "@/types";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Team — Document Studio" },
      { name: "description", content: "Keep a list of the people who work with your documents and their roles." },
      { property: "og:title", content: "Team — Document Studio" },
      { property: "og:description", content: "Keep a list of the people who work with your documents and their roles." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamPage,
});

const ROLES: TeamMember["role"][] = ["Admin", "Editor", "Viewer"];
const schema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(100),
  email: z.string().trim().email("Enter a valid email address.").max(255),
});

function TeamPage() {
  const team = useTeam();
  const save = useSaveTeamMember();
  const remove = useRemoveTeamMember();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamMember["role"]>("Editor");

  const add = () => {
    const parsed = schema.safeParse({ name, email });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    if ((team.data ?? []).some((m) => m.email.toLowerCase() === parsed.data.email.toLowerCase())) {
      toast.error("Someone with that email is already on the team.");
      return;
    }
    save.mutate(
      { id: crypto.randomUUID(), ...parsed.data, role },
      {
        onSuccess: () => {
          setName("");
          setEmail("");
          toast.success(`${parsed.data.name} added.`);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <PageTitle icon={Users}>Team</PageTitle>
      <p className="max-w-2xl text-sm text-muted-foreground">
        This is a list of team members and their roles. Sign-in and permissions are not part of this version — they
        need a server, which you plan to add with your own database.
      </p>

      <SectionCard title="Add a team member">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_160px_auto]">
          <Field label="Name" htmlFor="team-name">
            <Input id="team-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email" htmlFor="team-email">
            <Input id="team-email" type="email" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="team-role">
            <Select value={role} onValueChange={(value) => setRole(ROLES.find((r) => r === value) ?? "Editor")}>
              <SelectTrigger id="team-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Button type="button" onClick={add}>
            <Plus /> Add member
          </Button>
        </div>
      </SectionCard>

      <SectionCard title={`Members (${team.data?.length ?? 0})`}>
        {(team.data ?? []).length === 0 ? (
          <EmptyState>No team members yet.</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {(team.data ?? []).map((member) => (
              <li key={member.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-display text-sm font-semibold text-primary-foreground">
                    {member.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy">{member.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-sm bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground">{member.role}</span>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" aria-label={`Remove ${member.name}`} onClick={() => remove.mutate(member.id)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
