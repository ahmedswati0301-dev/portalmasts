// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { checkSupabaseApiHealth } from "./db-check.mjs";

const projectUrl = "https://cvvfzgzuxyhbskdwemln.supabase.co";
const publishableKey = "sb_publishable_test-key";

describe("checkSupabaseApiHealth", () => {
  it("uses the Auth health endpoint with the publishable key in the apikey header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    await expect(checkSupabaseApiHealth(projectUrl, publishableKey, fetchMock)).resolves.toEqual({
      ok: true,
      status: 200,
      details: "status: ok",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${projectUrl}/auth/v1/health`,
      expect.objectContaining({
        headers: { apikey: publishableKey, accept: "application/json" },
      }),
    );
  });

  it("returns actual failure status and safe response details without exposing credentials", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: `Rejected ${publishableKey}`,
          error: "invalid_api_key",
          debug: "not exposed",
        }),
        { status: 401, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(checkSupabaseApiHealth(projectUrl, publishableKey, fetchMock)).resolves.toEqual({
      ok: false,
      status: 401,
      details: "message: Rejected [redacted]; error: invalid_api_key",
    });
  });
});
