import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getSupabaseClient } from "@/lib/supabase";
import { useSupabaseAuth } from "@/hooks/use-supabase-auth";

export function SupabaseAuthPanel() {
  const auth = useSupabaseAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
      if (error) throw error;
      setPassword("");
      await queryClient.invalidateQueries();
      setMessage("Signed in.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await getSupabaseClient().auth.signOut();
      if (error) throw error;
      await queryClient.invalidateQueries();
      setMessage("Signed out.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setBusy(false);
    }
  };

  if (!auth.configured) {
    return (
      <p className="text-xs leading-4 text-sidebar-foreground/70">
        Add Supabase values to .env.local to enable tax invoices.
      </p>
    );
  }
  if (auth.loading)
    return <p className="text-xs text-sidebar-foreground/70">Checking invoice access…</p>;
  if (auth.error)
    return (
      <p role="alert" className="text-xs text-destructive">
        {auth.error}
      </p>
    );
  if (auth.session) {
    return (
      <div className="space-y-2">
        <p className="truncate text-xs text-sidebar-foreground/70">
          Invoices signed in as {auth.session.user.email}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          disabled={busy}
          onClick={signOut}
        >
          Sign out
        </Button>
        {message && (
          <p className="text-xs text-sidebar-foreground/70" role="status">
            {message}
          </p>
        )}
      </div>
    );
  }
  return (
    <form className="space-y-2" onSubmit={signIn}>
      <p className="text-xs leading-4 text-sidebar-foreground/70">
        Sign in to access Supabase tax invoices.
      </p>
      <Input
        type="email"
        autoComplete="username"
        aria-label="Supabase account email"
        placeholder="Account email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Input
        type="password"
        autoComplete="current-password"
        aria-label="Supabase account password"
        placeholder="Password"
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <Button type="submit" size="sm" className="w-full" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </Button>
      {message && (
        <p className="text-xs text-sidebar-foreground/70" role="alert">
          {message}
        </p>
      )}
    </form>
  );
}
