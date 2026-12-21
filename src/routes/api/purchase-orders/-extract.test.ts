import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateChatCompletion, type ChatCompletion } from "@lovable.dev/ai-gateway";
import { handlePurchaseOrderExtraction } from "./extract";

vi.mock("@lovable.dev/ai-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@lovable.dev/ai-gateway")>();
  return { ...actual, generateChatCompletion: vi.fn() };
});

const MODEL = "google/gemini-3-flash-preview";
const extraction = {
  po_number: "PO-42",
  customer: { company_name: "Buyer Co" },
  items: [{ description: "Widget", quantity: "2", unit_price: "3.50", amount: "7" }],
};
const gatewayResponse = {
  choices: [
    {
      finish_reason: "stop",
      index: 0,
      message: { role: "assistant", content: JSON.stringify(extraction) },
    },
  ],
  created: 0,
  id: "test-run",
  model: MODEL,
  object: "chat.completion",
} satisfies ChatCompletion<typeof MODEL>;

class FormDataRequest extends Request {
  constructor(private readonly form: FormData) {
    super("http://localhost/api/purchase-orders/extract", { method: "POST" });
  }

  override formData() {
    return Promise.resolve(this.form);
  }
}

describe("purchase-order extraction API", () => {
  const previousApiKey = process.env["LOVABLE_API_KEY"];

  beforeEach(() => {
    process.env["LOVABLE_API_KEY"] = "test-key";
    vi.mocked(generateChatCompletion).mockReset();
    vi.mocked(generateChatCompletion).mockResolvedValue(gatewayResponse);
  });

  afterEach(() => {
    if (previousApiKey === undefined) delete process.env["LOVABLE_API_KEY"];
    else process.env["LOVABLE_API_KEY"] = previousApiKey;
  });

  it("sends image bytes to the Gemini model through the server AI gateway", async () => {
    const form = new FormData();
    form.set("supplierName", "Our Company");
    const image = new File([new Uint8Array([1, 2, 3])], "order.png", { type: "image/png" });
    Object.defineProperty(image, "arrayBuffer", {
      value: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    form.set("file", image);

    const response = await handlePurchaseOrderExtraction(new FormDataRequest(form));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      ok: true,
      model: MODEL,
      data: { po_number: "PO-42", customer: { company_name: "Buyer Co" } },
    });
    expect(generateChatCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        model: MODEL,
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: "user",
            content: expect.arrayContaining([
              expect.objectContaining({ type: "text", text: "supplierName: Our Company" }),
              expect.objectContaining({
                type: "image_url",
                image_url: { url: expect.stringMatching(/^data:image\/png;base64,/) },
              }),
            ]),
          }),
        ]),
      }),
      expect.objectContaining({ apiKey: "test-key", maxRetries: 0 }),
    );
  });

  it("reports missing server credentials without attempting a gateway call", async () => {
    delete process.env["LOVABLE_API_KEY"];
    const form = new FormData();
    form.set("documentText", "PO-42");

    const response = await handlePurchaseOrderExtraction(new FormDataRequest(form));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "AI extraction is not configured on the server.",
    });
    expect(generateChatCompletion).not.toHaveBeenCalled();
  });
});
