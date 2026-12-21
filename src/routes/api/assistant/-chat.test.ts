import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateChatCompletion, type ChatCompletion } from "@lovable.dev/ai-gateway";
import { handlePortalAssistantChat } from "./chat";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  generateChatCompletion: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@lovable.dev/ai-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@lovable.dev/ai-gateway")>();
  return { ...actual, generateChatCompletion: mocks.generateChatCompletion };
});

const MODEL = "google/gemini-3-flash-preview";
const gatewayResponse = {
  choices: [
    {
      finish_reason: "stop",
      index: 0,
      message: {
        role: "assistant",
        content: JSON.stringify({
          answer: "Open Tax Invoices from the sidebar.",
          actions: [{ label: "Open Tax Invoices", to: "/tax-invoice" }],
        }),
      },
    },
  ],
  created: 0,
  id: "assistant-test",
  model: MODEL,
  object: "chat.completion",
} satisfies ChatCompletion<typeof MODEL>;

const previousEnvironment = {
  apiKey: process.env["LOVABLE_API_KEY"],
  supabaseUrl: process.env["VITE_SUPABASE_URL"],
  supabaseAnonKey: process.env["VITE_SUPABASE_ANON_KEY"],
};

function assistantRequest(options?: { token?: string; messages?: unknown }) {
  const headers = new Headers({ "content-type": "application/json" });
  if (options?.token) headers.set("authorization", `Bearer ${options.token}`);
  return new Request("http://localhost/api/assistant/chat", {
    method: "POST",
    headers,
    body: JSON.stringify(
      options?.messages ?? {
        messages: [{ role: "user", content: "How do I create an invoice?" }],
      },
    ),
  });
}

describe("Portal Assistant API", () => {
  beforeEach(() => {
    process.env["LOVABLE_API_KEY"] = "test-key";
    process.env["VITE_SUPABASE_URL"] = "https://example.supabase.co";
    process.env["VITE_SUPABASE_ANON_KEY"] = "public-test-key";
    mocks.getUser.mockReset().mockResolvedValue({
      data: { user: { id: "test-user" } },
      error: null,
    });
    mocks.rpc.mockReset().mockResolvedValue({
      data: [{ approval_status: "approved", company_id: "company-1", member_role: "member" }],
      error: null,
    });
    mocks.createClient.mockReset().mockReturnValue({
      auth: { getUser: mocks.getUser },
      rpc: mocks.rpc,
    });
    mocks.generateChatCompletion.mockReset().mockResolvedValue(gatewayResponse);
  });

  afterEach(() => {
    if (previousEnvironment.apiKey === undefined) delete process.env["LOVABLE_API_KEY"];
    else process.env["LOVABLE_API_KEY"] = previousEnvironment.apiKey;
    if (previousEnvironment.supabaseUrl === undefined) delete process.env["VITE_SUPABASE_URL"];
    else process.env["VITE_SUPABASE_URL"] = previousEnvironment.supabaseUrl;
    if (previousEnvironment.supabaseAnonKey === undefined)
      delete process.env["VITE_SUPABASE_ANON_KEY"];
    else process.env["VITE_SUPABASE_ANON_KEY"] = previousEnvironment.supabaseAnonKey;
  });

  it("answers authenticated company members through the Lovable gateway", async () => {
    const response = await handlePortalAssistantChat(assistantRequest({ token: "session-token" }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      answer: "Open Tax Invoices from the sidebar.",
      actions: [{ label: "Open Tax Invoices", to: "/tax-invoice" }],
    });
    expect(mocks.rpc).toHaveBeenCalledWith("get_my_access");
    expect(generateChatCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        model: MODEL,
        response_format: { type: "json_object" },
        messages: expect.arrayContaining([
          expect.objectContaining({ role: "system" }),
          expect.objectContaining({ role: "user", content: "How do I create an invoice?" }),
        ]),
      }),
      expect.objectContaining({ apiKey: "test-key", maxRetries: 0 }),
    );
  });

  it("rejects unapproved accounts without calling the AI gateway", async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ approval_status: "pending", company_id: "company-1", member_role: null }],
      error: null,
    });

    const response = await handlePortalAssistantChat(assistantRequest({ token: "session-token" }));

    expect(response.status).toBe(403);
    expect(mocks.generateChatCompletion).not.toHaveBeenCalled();
  });

  it("requires a bearer session before checking access or calling AI", async () => {
    const response = await handlePortalAssistantChat(assistantRequest());

    expect(response.status).toBe(401);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.generateChatCompletion).not.toHaveBeenCalled();
  });

  it("explains assistant availability without exposing setup details", async () => {
    delete process.env["LOVABLE_API_KEY"];

    const response = await handlePortalAssistantChat(assistantRequest({ token: "session-token" }));
    const payload = (await response.json()) as { error: string };

    expect(response.status).toBe(503);
    expect(payload.error).toContain("contact your company administrator");
    expect(payload.error.toLowerCase()).not.toContain("configured");
    expect(payload.error.toLowerCase()).not.toContain("server");
    expect(mocks.generateChatCompletion).not.toHaveBeenCalled();
  });
});
