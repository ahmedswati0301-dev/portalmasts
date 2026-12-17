import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_DOCUMENT_TEXT_LENGTH = 100_000;
const PROVIDER_TIMEOUT_MS = 90_000;
const ACCEPTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";

const nullableString = z.string().trim().max(500).nullable();
const nullableNumber = z.number().finite().nullable();

const purchaseOrderSchema = z.object({
  po_number: nullableString,
  po_date: nullableString,
  reference: nullableString,
  quotation_ref: nullableString,
  project_id: nullableString,
  currency: nullableString,
  customer: z.object({
    company_name: nullableString,
    contact_person: nullableString,
    address: nullableString,
    email: nullableString,
    phone: nullableString,
    trn: nullableString,
  }),
  items: z
    .array(
      z.object({
        item_code: nullableString,
        description: nullableString,
        details: nullableString,
        quantity: nullableNumber,
        unit: nullableString,
        unit_price: nullableNumber,
        discount: nullableNumber,
        vat_rate: nullableNumber,
        amount: nullableNumber,
      }),
    )
    .max(500),
  discount: nullableNumber,
  vat_rate: nullableNumber,
  vat_amount: nullableNumber,
  subtotal: nullableNumber,
  grand_total: nullableNumber,
  delivery_address: nullableString,
  delivery_date: nullableString,
  payment_terms: nullableString,
  notes: nullableString,
  page_count: nullableNumber,
});

const SYSTEM_PROMPT =
  "You extract purchase orders supplied to our company.\n" +
  "supplierName identifies our company, the supplier/vendor receiving the PO.\n" +
  "The customer is the buyer who issued the PO; never assign our company as the customer.\n" +
  "Read every page, header, footer and table. Extract every line item in original order, including continuation rows.\n" +
  "Copy descriptions, item codes, numbers and dates exactly as printed. Never invent, estimate or calculate missing values; use null.\n" +
  "Numbers must be plain JSON numbers without currency symbols or thousands separators. Percentages are numbers, e.g. 5 for 5%.\n" +
  "Use yyyy-mm-dd only when the date is unambiguous; otherwise retain the printed date.\n" +
  "Return only one JSON object, with no Markdown or commentary.";

function failure(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

function stripCodeFence(text: string) {
  const trimmed = text.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match ? (match[1] ?? trimmed).trim() : trimmed;
}

function normalizeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value === "string") {
    const cleaned = value
      .replace(/,/g, "")
      .replace(/[%$€£AED\s]/gi, "")
      .trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  return Number.NaN;
}

function normalizeData(raw: unknown) {
  if (!raw || typeof raw !== "object") throw new Error("The AI returned an invalid object.");
  const value = raw as Record<string, unknown>;
  const customerValue =
    value["customer"] && typeof value["customer"] === "object"
      ? (value["customer"] as Record<string, unknown>)
      : {};
  const nullableStringValue = (candidate: Record<string, unknown>, key: string) => {
    const found = candidate[key];
    if (typeof found === "string" && found.trim()) return found.trim();
    if (typeof found === "number" && Number.isFinite(found)) return String(found);
    return null;
  };
  const candidate = {
    po_number: nullableStringValue(value, "po_number"),
    po_date: nullableStringValue(value, "po_date"),
    reference: nullableStringValue(value, "reference"),
    quotation_ref: nullableStringValue(value, "quotation_ref"),
    project_id: nullableStringValue(value, "project_id"),
    currency: nullableStringValue(value, "currency"),
    customer: {
      company_name: nullableStringValue(customerValue, "company_name"),
      contact_person: nullableStringValue(customerValue, "contact_person"),
      address: nullableStringValue(customerValue, "address"),
      email: nullableStringValue(customerValue, "email"),
      phone: nullableStringValue(customerValue, "phone"),
      trn: nullableStringValue(customerValue, "trn"),
    },
    items: Array.isArray(value["items"])
      ? value["items"]
          .filter((item) => item && typeof item === "object")
          .map((item) => {
            const row = item as Record<string, unknown>;
            return {
              item_code:
                typeof row["item_code"] === "number"
                  ? String(row["item_code"])
                  : (row["item_code"] ?? null),
              description:
                typeof row["description"] === "number"
                  ? String(row["description"])
                  : (row["description"] ?? null),
              details:
                typeof row["details"] === "number"
                  ? String(row["details"])
                  : (row["details"] ?? null),
              quantity: normalizeNumber(row["quantity"]),
              unit: typeof row["unit"] === "number" ? String(row["unit"]) : (row["unit"] ?? null),
              unit_price: normalizeNumber(row["unit_price"]),
              discount: normalizeNumber(row["discount"]),
              vat_rate: normalizeNumber(row["vat_rate"]),
              amount: normalizeNumber(row["amount"]),
            };
          })
          .filter((row) =>
            [
              row.item_code,
              row.description,
              row.details,
              row.quantity,
              row.unit,
              row.unit_price,
              row.amount,
            ].some((field) => field !== null && field !== ""),
          )
      : [],
    discount: normalizeNumber(value["discount"]),
    vat_rate: normalizeNumber(value["vat_rate"]),
    vat_amount: normalizeNumber(value["vat_amount"]),
    subtotal: normalizeNumber(value["subtotal"]),
    grand_total: normalizeNumber(value["grand_total"]),
    delivery_address: nullableStringValue(value, "delivery_address"),
    delivery_date: nullableStringValue(value, "delivery_date"),
    payment_terms: nullableStringValue(value, "payment_terms"),
    notes: nullableStringValue(value, "notes"),
    page_count: normalizeNumber(value["page_count"]),
  };
  for (const key of [
    "discount",
    "vat_rate",
    "vat_amount",
    "subtotal",
    "grand_total",
    "page_count",
  ]) {
    if (key in candidate)
      (candidate as Record<string, unknown>)[key] = normalizeNumber(
        (candidate as Record<string, unknown>)[key],
      );
  }
  return purchaseOrderSchema.parse(candidate);
}

function providerError(status: number, body: string): Error & { code?: string } {
  const lower = `${status} ${body}`.toLowerCase();
  const error = new Error(
    lower.includes("429") || lower.includes("rate")
      ? "The AI rate limit was exceeded. Wait briefly and try again."
      : lower.includes("credit") || lower.includes("billing") || lower.includes("quota")
        ? "The AI service has insufficient credits."
        : lower.includes("401") || lower.includes("403") || lower.includes("permission")
          ? "The AI provider is not authorized. Check the server configuration."
          : "The AI provider could not process the file.",
  ) as Error & { code?: string };
  error.code =
    lower.includes("429") || lower.includes("rate")
      ? "rate_limit"
      : lower.includes("credit") || lower.includes("billing") || lower.includes("quota")
        ? "credits"
        : lower.includes("401") || lower.includes("403") || lower.includes("permission")
          ? "permission"
          : "provider";
  return error;
}

export const Route = createFileRoute("/api/purchase-orders/extract")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const contentLength = Number(request.headers.get("content-length") ?? 0);
          if (contentLength > MAX_BYTES + 1024 * 1024) {
            return failure("That file is larger than 10 MB.");
          }
          const form = await request.formData();
          const file = form.get("file");
          const documentText = String(form.get("documentText") ?? "").trim();
          const supplierName = String(form.get("supplierName") ?? "")
            .trim()
            .slice(0, 300);
          const accountId = process.env["CLOUDFLARE_ACCOUNT_ID"];
          const apiToken = process.env["CLOUDFLARE_API_TOKEN"];
          if (!accountId || !apiToken) {
            return failure("AI extraction is not configured on the server.", 503);
          }

          let userContent:
            | string
            | Array<
                { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }
              >;
          if (file instanceof File) {
            if (!file.size) return failure("The selected file is empty.");
            if (file.size > MAX_BYTES) return failure("That file is larger than 10 MB.");
            if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
              return failure(
                "Unsupported file type. Choose JPG, JPEG or PNG, or process a PDF locally.",
              );
            }
            const bytes = await file.arrayBuffer();
            if (!bytes.byteLength) return failure("The selected file is unreadable.");
            userContent = [
              { type: "text", text: `supplierName: ${supplierName || "Not provided"}` },
              {
                type: "image_url",
                image_url: { url: `data:${file.type};base64,${bytesToBase64(bytes)}` },
              },
            ];
          } else {
            if (!documentText) return failure("Choose a file to extract.");
            if (documentText.length > MAX_DOCUMENT_TEXT_LENGTH) {
              return failure(
                "This PDF contains too much text to process. Choose a smaller document.",
              );
            }
            userContent =
              `supplierName: ${supplierName || "Not provided"}\n\n` +
              `Purchase-order text from all PDF pages:\n${documentText}`;
          }

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
          let payload: {
            choices?: Array<{ message?: { content?: string | null } }>;
          };
          try {
            const response = await fetch(
              `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: MODEL,
                  temperature: 0,
                  max_tokens: 4096,
                  response_format: { type: "json_object" },
                  messages: [
                    { role: "system", content: SYSTEM_PROMPT },
                    { role: "user", content: userContent },
                  ],
                }),
                signal: controller.signal,
              },
            );
            if (!response.ok) {
              const body = await response.text();
              const error = providerError(response.status, body);
              console.error("Workers AI returned an HTTP error", {
                status: response.status,
                cfRay: response.headers.get("cf-ray"),
                code: error.code,
              });
              throw error;
            }
            payload = (await response.json()) as {
              choices?: Array<{ message?: { content?: string | null } }>;
            };
          } catch (error) {
            if (controller.signal.aborted) {
              console.error("Workers AI request timed out", {
                timeoutMs: PROVIDER_TIMEOUT_MS,
              });
              const timeoutError = new Error(
                "The AI provider took too long to respond. Try again later.",
              ) as Error & { code?: string };
              timeoutError.code = "timeout";
              throw timeoutError;
            }
            const code =
              error instanceof Error ? (error as Error & { code?: string }).code : undefined;
            if (!code) {
              console.error("Workers AI request failed before a response", {
                errorName: error instanceof Error ? error.name : "UnknownError",
              });
              const networkError = new Error("The AI provider could not be reached.") as Error & {
                code?: string;
              };
              networkError.code = "provider";
              throw networkError;
            }
            throw error;
          } finally {
            clearTimeout(timeout);
          }
          const content = payload.choices?.[0]?.message?.content ?? "";

          if (!content.trim()) throw new Error("The AI returned empty content.");
          let parsed: unknown;
          try {
            parsed = JSON.parse(stripCodeFence(content));
          } catch {
            throw new Error("The AI returned malformed JSON.");
          }
          let data;
          try {
            data = normalizeData(parsed);
          } catch {
            throw new Error("The AI returned an invalid purchase order structure.");
          }
          const hasCustomer = Object.values(data.customer).some(
            (value) => typeof value === "string" && value.trim(),
          );
          if (!hasCustomer && !data.po_number && data.items.length === 0) {
            throw new Error("No purchase order information was found.");
          }
          return Response.json({ ok: true, data, model: MODEL });
        } catch (error) {
          if (error instanceof Error) {
            const code = (error as Error & { code?: string }).code;
            const message =
              code === "rate_limit"
                ? error.message
                : code === "credits"
                  ? error.message
                  : code === "permission"
                    ? error.message
                    : code === "timeout"
                      ? error.message
                      : code === "provider"
                        ? error.message
                        : [
                              "The AI returned empty content.",
                              "The AI returned malformed JSON.",
                              "The AI returned an invalid purchase order structure.",
                              "No purchase order information was found.",
                            ].includes(error.message)
                          ? error.message
                          : "The AI extraction could not be completed.";
            return failure(message, code === "timeout" ? 504 : code ? 502 : 400);
          }
          return failure("The AI extraction could not be completed.", 500);
        }
      },
    },
  },
});

function bytesToBase64(bytes: ArrayBuffer) {
  const chunk = 0x8000;
  let binary = "";
  const view = new Uint8Array(bytes);
  for (let index = 0; index < view.length; index += chunk) {
    binary += String.fromCharCode(...view.subarray(index, index + chunk));
  }
  return btoa(binary);
}
