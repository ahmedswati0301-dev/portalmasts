import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSupabaseKeyDiagnostic,
  isInvoiceDatabaseOperationsEnabled,
  testSupabaseConnection,
} from "@/lib/supabase";

const projectUrl = "https://cvvfzgzuxyhbskdwemln.supabase.co";
const publishableKey = "sb_publishable_test-key";

function setSupabaseEnv(url?: string, key?: string) {
  vi.stubEnv("VITE_SUPABASE_URL", url ?? "");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", key ?? "");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Supabase key diagnostic", () => {
  it("reports only safe status flags for a publishable key", () => {
    setSupabaseEnv(projectUrl, publishableKey);

    expect(getSupabaseKeyDiagnostic()).toEqual({
      variableExists: true,
      isEmpty: false,
      isPlaceholder: false,
      startsWithSbPublishable: true,
    });
  });

  it("distinguishes a missing key from a placeholder without returning it", () => {
    setSupabaseEnv(projectUrl, "your-public-key");

    expect(getSupabaseKeyDiagnostic()).toEqual({
      variableExists: true,
      isEmpty: false,
      isPlaceholder: true,
      startsWithSbPublishable: false,
    });

    setSupabaseEnv(projectUrl, "");
    expect(getSupabaseKeyDiagnostic()).toEqual({
      variableExists: true,
      isEmpty: true,
      isPlaceholder: false,
      startsWithSbPublishable: false,
    });
  });
});

describe("testSupabaseConnection", () => {
  it("reports missing environment variables clearly", async () => {
    setSupabaseEnv();

    await expect(testSupabaseConnection()).rejects.toThrow(
      "Missing VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY",
    );
  });

  it("refuses a service-role JWT before making a request", async () => {
    const serviceRoleKey = `header.${btoa(JSON.stringify({ role: "service_role" }))}.signature`;
    setSupabaseEnv(projectUrl, serviceRoleKey);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(testSupabaseConnection()).rejects.toThrow("never a secret or service_role key");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the configured standalone Supabase project's URL", async () => {
    const standaloneProjectUrl = "https://new-project.supabase.co";
    setSupabaseEnv(standaloneProjectUrl, publishableKey);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 })),
    );

    await expect(testSupabaseConnection()).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      `${standaloneProjectUrl}/auth/v1/health`,
      expect.any(Object),
    );
  });

  it("rejects a placeholder public key before making a request", async () => {
    setSupabaseEnv(projectUrl, "your-supabase-publishable-or-anon-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(testSupabaseConnection()).rejects.toThrow("still a placeholder");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the explicit invoice operations environment gate", () => {
    vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "false");
    expect(isInvoiceDatabaseOperationsEnabled()).toBe(false);

    vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "true");
    expect(isInvoiceDatabaseOperationsEnabled()).toBe(true);

    vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "yes");
    expect(isInvoiceDatabaseOperationsEnabled).toThrow(
      "VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED must be true or false",
    );
  });

  it("checks Auth API health without querying application tables", async () => {
    setSupabaseEnv(projectUrl, publishableKey);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ status: "ok" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(testSupabaseConnection()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      `${projectUrl}/auth/v1/health`,
      expect.objectContaining({
        headers: {
          apikey: publishableKey,
          accept: "application/json",
        },
      }),
    );
  });

  it("explains when Supabase rejects the configured key", async () => {
    setSupabaseEnv(projectUrl, publishableKey);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(testSupabaseConnection()).rejects.toThrow(
      "Supabase Auth health endpoint rejected the configured key (HTTP 401)",
    );
  });
});
