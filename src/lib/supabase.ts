import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type AppSupabaseClient = ReturnType<typeof createClient<Database, "public">>;
const SUPABASE_PROJECT_HOST = "vnetjcbnapccflrhgypr.supabase.co";
const PLACEHOLDER_PUBLIC_KEY_PATTERN = /^(your-|replace-me|<)/i;
let client: AppSupabaseClient | undefined;

export function getSupabaseKeyDiagnostic() {
  const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const key = rawKey?.trim() ?? "";

  return {
    variableExists: typeof rawKey === "string",
    isEmpty: key.length === 0,
    isPlaceholder: PLACEHOLDER_PUBLIC_KEY_PATTERN.test(key),
    startsWithSbPublishable: key.startsWith("sb_publishable_"),
  };
}

export function isSupabaseConfigured() {
  return Boolean(
    import.meta.env.VITE_SUPABASE_URL?.trim() && import.meta.env.VITE_SUPABASE_ANON_KEY?.trim(),
  );
}

export function isInvoiceDatabaseOperationsEnabled() {
  const flag = import.meta.env.VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED?.trim().toLowerCase();
  if (flag && flag !== "true" && flag !== "false") {
    throw new Error("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED must be true or false.");
  }
  return flag === "true";
}

export function assertInvoiceDatabaseOperationsEnabled() {
  if (!isInvoiceDatabaseOperationsEnabled()) {
    throw new Error(
      "Tax Invoice database operations remain disabled until the company-based schema, RLS policies, and authenticated flows have been verified.",
    );
  }
}

function isServiceRoleKey(key: string) {
  if (key.startsWith("sb_secret_")) return true;

  const payload = key.split(".")[1];
  if (!payload) return false;

  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return JSON.parse(decoded).role === "service_role";
  } catch {
    return false;
  }
}

function getSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  const missing = [!url && "VITE_SUPABASE_URL", !anonKey && "VITE_SUPABASE_ANON_KEY"].filter(
    Boolean,
  );

  if (missing.length) {
    throw new Error(
      `Missing ${missing.join(" and ")}. Set them in .env.local or Vercel Project Settings > Environment Variables, then restart or redeploy.`,
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url!);
  } catch {
    throw new Error("VITE_SUPABASE_URL must be a valid Supabase project URL.");
  }

  const isLocalhost = ["localhost", "127.0.0.1", "[::1]"].includes(parsedUrl.hostname);
  if (parsedUrl.protocol !== "https:" && !(parsedUrl.protocol === "http:" && isLocalhost)) {
    throw new Error("VITE_SUPABASE_URL must use HTTPS (HTTP is allowed for localhost only).");
  }
  if (!isLocalhost && parsedUrl.hostname !== SUPABASE_PROJECT_HOST) {
    throw new Error(
      `VITE_SUPABASE_URL must target the approved standalone Supabase project (${SUPABASE_PROJECT_HOST}).`,
    );
  }
  if (
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error("VITE_SUPABASE_URL must contain only the project origin.");
  }

  if (isServiceRoleKey(anonKey!)) {
    throw new Error(
      "VITE_SUPABASE_ANON_KEY must contain a publishable/anon key, never a secret or service_role key.",
    );
  }
  if (PLACEHOLDER_PUBLIC_KEY_PATTERN.test(anonKey!)) {
    throw new Error("VITE_SUPABASE_ANON_KEY is still a placeholder; set the project's public key.");
  }

  return { url: parsedUrl.origin, anonKey: anonKey! };
}

export function getSupabaseClient(): AppSupabaseClient {
  const { url, anonKey } = getSupabaseConfig();
  if (!client) {
    client = createClient<Database, "public">(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

export async function testSupabaseConnection(): Promise<void> {
  const { url, anonKey } = getSupabaseConfig();
  getSupabaseClient();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let response: Response;

  try {
    response = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey, accept: "application/json" },
      signal: controller.signal,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "The Supabase Auth API health check timed out."
        : "Could not reach the Supabase Auth API. Check the project URL and network connection.";
    throw new Error(message);
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Supabase Auth health endpoint rejected the configured key (HTTP ${response.status}).`,
    );
  }

  if (!response.ok) {
    throw new Error(`Supabase Auth health check failed with HTTP ${response.status}.`);
  }
}
