import type { DocumentRecord, InvoiceStatus, LineItem } from "@/types";

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** First non-empty value among the given keys, matched without regard to case, spaces or underscores. */
function pick(source: Json, keys: string[]): unknown {
  const wanted = keys.map((k) => k.toLowerCase().replace(/[\s_\-.]/g, ""));
  for (const [key, value] of Object.entries(source)) {
    if (value === null || value === undefined || value === "") continue;
    if (wanted.includes(key.toLowerCase().replace(/[\s_\-.]/g, ""))) return value;
  }
  return undefined;
}

const text = (v: unknown, max = 2000) =>
  typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "";

function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const parsed = parseFloat(v.replace(/[^0-9.\-]/g, ""));
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function isoDate(v: unknown): string {
  const raw = text(v, 40);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dmy = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(raw);
  if (dmy) return `${dmy[3]}-${(dmy[2] ?? "").padStart(2, "0")}-${(dmy[1] ?? "").padStart(2, "0")}`;
  return "";
}

/**
 * Maps an uploaded JSON object onto a document. Accepts the template's shape and common
 * variations (flat keys such as "customerName", "po_number", "items[].quantity").
 * Unknown keys are ignored; missing keys leave the form unchanged.
 */
export function mapJsonToDocument(input: unknown, doc: DocumentRecord): DocumentRecord {
  if (!isObject(input)) throw new Error("The file must contain one JSON object, like the template.");
  const customerSource = pick(input, ["customer", "client", "billTo", "deliverTo", "quotationTo"]);
  const customer = isObject(customerSource) ? customerSource : {};
  const flatName = typeof customerSource === "string" ? customerSource : pick(input, ["customerName", "clientName"]);

  const rawItems = pick(input, ["items", "lineItems", "lines", "products"]);
  const items: LineItem[] = Array.isArray(rawItems)
    ? rawItems
        .filter(isObject)
        .slice(0, 500)
        .map((row) => ({
          id: crypto.randomUUID(),
          code: text(pick(row, ["code", "itemCode", "sku", "partNo"]), 100),
          description: text(pick(row, ["description", "desc", "name", "item"])),
          qty: num(pick(row, ["qty", "quantity"])) ?? 1,
          uom: text(pick(row, ["uom", "unit"]), 20) || "Nos",
          unitPrice: num(pick(row, ["unitPrice", "price", "rate"])) ?? 0,
          ...(doc.type === "tax_invoice" ? { unitCost: num(pick(row, ["unitCost", "costPrice"])) ?? null } : {}),
        }))
    : [];

  const notes = pick(input, ["notes", "terms", "termsAndConditions", "additionalInstructions"]);
  const or = (value: string, fallback: string) => value || fallback;
  const rawStatus = text(pick(input, ["status"]), 20).toLowerCase();
  const status: InvoiceStatus | undefined =
    rawStatus === "draft" || rawStatus === "finalized" || rawStatus === "cancelled" ? rawStatus : undefined;

  return {
    ...doc,
    number: or(text(pick(input, ["number", "documentNumber", "quoteNo", "invoiceNo", "deliveryNoteNo"]), 60), doc.number),
    date: or(isoDate(pick(input, ["date", "documentDate", "invoiceDate", "deliveryDate"])), doc.date),
    ...(doc.type === "tax_invoice"
      ? {
          dueDate: or(isoDate(pick(input, ["dueDate", "due_date"])), doc.dueDate ?? ""),
          status: status ?? doc.status ?? "finalized",
        }
      : {}),
    poNumber: or(text(pick(input, ["poNumber", "po", "purchaseOrder"]), 100), doc.poNumber),
    reference: or(text(pick(input, ["reference", "ref"]), 100), doc.reference),
    paymentTerms: or(text(pick(input, ["paymentTerms", "payment"]), 300), doc.paymentTerms),
    validity: or(text(pick(input, ["validity"]), 100), doc.validity),
    deliveryLocation: or(text(pick(input, ["deliveryLocation", "deliveryAddress"]), 500), doc.deliveryLocation),
    vatPercent: num(pick(input, ["vatPercent", "vat", "vatRate"])) ?? doc.vatPercent,
    currency: or(text(pick(input, ["currency"]), 8), doc.currency),
    costBeforeVat: num(pick(input, ["costBeforeVat", "cost"])) ?? doc.costBeforeVat,
    notes: Array.isArray(notes) ? notes.map((n) => text(n)).filter(Boolean).join("\n") : or(text(notes, 5000), doc.notes),
    customer: {
      name: or(text(pick(customer, ["name", "company"]) ?? flatName, 300), doc.customer.name),
      address: or(text(pick(customer, ["address"]) ?? pick(input, ["customerAddress"]), 500), doc.customer.address),
      attention: or(text(pick(customer, ["attention", "contact", "attn"]) ?? pick(input, ["attention"]), 200), doc.customer.attention),
      trn: or(text(pick(customer, ["trn"]) ?? pick(input, ["customerTrn"]), 40), doc.customer.trn),
      phone: or(text(pick(customer, ["phone", "tel"]) ?? pick(input, ["customerPhone"]), 60), doc.customer.phone),
      email: or(text(pick(customer, ["email"]) ?? pick(input, ["customerEmail"]), 255), doc.customer.email),
    },
    items: items.length ? items : doc.items,
  };
}

/** The file offered by "Download JSON template". */
export function jsonTemplate(doc: DocumentRecord) {
  return {
    number: doc.number,
    date: doc.date,
    ...(doc.type === "tax_invoice" ? { dueDate: doc.dueDate ?? "", status: doc.status ?? "finalized" } : {}),
    poNumber: "PO6311-0028694",
    reference: "PO6311-0027684",
    paymentTerms: "Cash / CDC / Bank Transfer",
    validity: "7 Days",
    deliveryLocation: "United Arab Emirates",
    currency: doc.currency,
    vatPercent: doc.vatPercent,
    customer: {
      name: "Customer company name",
      address: "Dubai, United Arab Emirates",
      attention: "Contact person",
      trn: "100000000000003",
      phone: "+971 00 0000000",
      email: "customer@example.com",
    },
    items: [
      {
        code: "PE-0086130",
        description: "Item description",
        qty: 2,
        uom: "Nos",
        unitPrice: 100,
        ...(doc.type === "tax_invoice" ? { unitCost: null } : {}),
      },
      {
        code: "",
        description: "Another item",
        qty: 1,
        uom: "Each",
        unitPrice: 250.5,
        ...(doc.type === "tax_invoice" ? { unitCost: null } : {}),
      },
    ],
    notes: ["First term or instruction.", "Second term or instruction."],
  };
}
