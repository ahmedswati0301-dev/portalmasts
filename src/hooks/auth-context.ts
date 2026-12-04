import { createContext, useContext } from "react";
import type { Session } from "@supabase/supabase-js";
import type { AuthAccess } from "@/services/auth";

export type AuthContextValue = {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  access: AuthAccess | null;
  error: string | null;
  refreshAccess: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
