import { afterEach, describe, expect, it, vi } from "vitest";

const { getSupabaseClientMock } = vi.hoisted(() => ({
  getSupabaseClientMock: vi.fn(),
}));

vi.mock("@/lib/supabase", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/supabase")>();
  return { ...actual, getSupabaseClient: getSupabaseClientMock };
});

import { countInvoiceRows } from "@/repositories/invoiceRepository";

afterEach(() => {
  vi.unstubAllEnvs();
  getSupabaseClientMock.mockReset();
});

function setupCountQuery(result: { count: number | null; error: Error | null }) {
  const query = {
    select: vi.fn(),
    is: vi.fn(),
  };
  query.select.mockReturnValue(query);
  query.is.mockResolvedValue(result);

  getSupabaseClientMock.mockReturnValue({
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }) },
    from: vi.fn().mockReturnValue(query),
  });

  return query;
}

describe("countInvoiceRows", () => {
  it("uses an exact count of active database invoices", async () => {
    vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "true");
    const query = setupCountQuery({ count: 7, error: null });

    await expect(countInvoiceRows()).resolves.toBe(7);
    expect(query.select).toHaveBeenCalledWith("id", { count: "exact", head: true });
    expect(query.is).toHaveBeenCalledWith("deleted_at", null);
  });

  it("throws if Supabase does not return a count", async () => {
    vi.stubEnv("VITE_SUPABASE_INVOICE_OPERATIONS_ENABLED", "true");
    setupCountQuery({ count: null, error: null });

    await expect(countInvoiceRows()).rejects.toThrow("Supabase did not return the invoice count");
  });
});
