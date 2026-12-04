import { useAuth } from "@/hooks/auth-context";

export function SupabaseAuthPanel() {
  const { session, access } = useAuth();

  return (
    <div className="space-y-1">
      <p className="truncate text-xs font-medium text-sidebar-foreground">
        {session?.user.email ?? "Signed in"}
      </p>
      <p className="text-xs text-sidebar-foreground/70">
        {access?.role === "admin" ? "Company administrator" : "Company member"}
      </p>
    </div>
  );
}
