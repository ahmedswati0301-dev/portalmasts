import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@/lib/supabase", () => ({
  getSupabaseClient: () => ({ rpc: authMocks.rpc }),
}));

import { canAccessApplication, getMyAccess, type AuthAccess } from "@/services/auth";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("company application access", () => {
  it("allows approved admins and members only when they have company membership", () => {
    const admin: AuthAccess = {
      approvalStatus: "approved",
      role: "admin",
      companyId: "company-uuid",
    };
    const member: AuthAccess = { ...admin, role: "member" };

    expect(canAccessApplication(admin)).toBe(true);
    expect(canAccessApplication(member)).toBe(true);
  });

  it.each(["pending", "rejected", "suspended"] as const)(
    "blocks accounts with %s approval status",
    (approvalStatus) => {
      expect(canAccessApplication({ approvalStatus, role: null, companyId: null })).toBe(false);
    },
  );

  it("fails closed if an approved profile has no company membership", () => {
    expect(canAccessApplication({ approvalStatus: "approved", role: null, companyId: null })).toBe(
      false,
    );
    expect(
      canAccessApplication({ approvalStatus: "approved", role: null, companyId: "company-uuid" }),
    ).toBe(false);
    expect(canAccessApplication(null)).toBe(false);
  });
});

describe("getMyAccess", () => {
  it("surfaces the database access-check error", async () => {
    authMocks.rpc.mockResolvedValue({
      data: null,
      error: { message: "function public.get_my_access() does not exist" },
    });

    await expect(getMyAccess()).rejects.toThrow("function public.get_my_access() does not exist");
  });
});
