import { linesFromLayoutText, lineText, parseDocument } from "@/services/extraction/parse";
import type { OwnCompany, TextLine } from "@/services/extraction/types";
import type { DocType, PurchaseOrderData } from "@/types";

const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const normalized = (value: string) => value.replace(/\D/g, "");

function labeledValue(lines: TextLine[], labels: string): string {
  const pattern = new RegExp(`(?:^|\\s{2,})(?:${labels})\\s*[:#.–-]?\\s*(.*?)\\s*$`, "i");
  for (const line of lines) {
    const text = lineText(line);
    const match = pattern.exec(text);
    const value = clean((match?.[1] ?? "").split(/\s{3,}/)[0] ?? "");
    if (value) return value;
  }
  return "";
}

function optional(value: string): string | null {
  return value.trim() || null;
}

function buyerBlock(lines: TextLine[]): TextLine[] {
  const buyerLabel = /^(?:buyer|customer|client|bill\s*to|sold\s*to|purchased\s*by)\b/i;
  const supplierLabel = /^(?:supplier|vendor|seller|our\s+company|from)\b/i;
  let start = -1;
  let supplierColumn = Number.POSITIVE_INFINITY;
  for (const [index, line] of lines.entries()) {
    const buyerIndex = line.segments.findIndex((segment) => buyerLabel.test(segment.text.trim()));
    if (buyerIndex < 0) continue;
    start = index;
    const supplier = line.segments.find(
      (segment, segmentIndex) =>
        segmentIndex > buyerIndex && supplierLabel.test(segment.text.trim()),
    );
    if (supplier) supplierColumn = supplier.x0;
    break;
  }
  if (start < 0) return [];

  const block: TextLine[] = [];
  for (const line of lines.slice(start)) {
    const visible = line.segments.filter((segment) => segment.x0 < supplierColumn);
    if (
      line.segments.some((segment) => supplierLabel.test(segment.text.trim())) &&
      visible.every((segment) => !buyerLabel.test(segment.text.trim()))
    ) {
      if (supplierColumn === Number.POSITIVE_INFINITY) break;
    }
    if (visible.length) block.push({ segments: visible });
  }
  return block;
}

function extractBuyer(lines: TextLine[], own: OwnCompany, type: DocType) {
  const fields = parseDocument(buyerBlock(lines), own, type);
  const ownName = own.name.trim().toLowerCase();
  const ownTrn = normalized(own.trn);
  const company = fields.customerName.trim().toLowerCase() === ownName ? "" : fields.customerName;
  const trn = normalized(fields.customerTrn) === ownTrn ? "" : fields.customerTrn;
  return {
    company_name: optional(company),
    contact_person: null,
    address: null,
    email: null,
    phone: null,
    trn: optional(trn),
  };
}

function itemData(lines: TextLine[], own: OwnCompany, type: DocType): PurchaseOrderData["items"] {
  const parsed = parseDocument(lines, own, type);
  console.debug(
    "PO table parser diagnostics",
    JSON.stringify({
      lines: lines
        .map((line, index) => ({
          index,
          text: lineText(line),
          segments: line.segments.map(({ x0, x1, text }) => ({ x0, x1, text })),
        }))
        .filter(({ text }) => /item number|description|unit price|9610034958|1,655\.70/i.test(text))
        .slice(0, 8),
      items: parsed.items,
    }),
  );
  return parsed.items.map((item) => ({
    item_code: optional(item.code),
    description: optional(item.description),
    details: null,
    quantity: item.qty || null,
    unit: optional(item.uom),
    unit_price: item.unitPrice || null,
    discount: null,
    vat_rate: null,
    amount: item.amount || null,
  }));
}

export function parsePurchaseOrderText(
  text: string,
  own: OwnCompany,
  type: DocType,
  pageCount = 1,
  sourceLines: TextLine[] = [],
): PurchaseOrderData {
  const lines = sourceLines.length ? sourceLines : linesFromLayoutText(text);
  const poNumber = labeledValue(
    lines,
    "(?:purchase\\s*order|p\\.?\\s*o\\.?|l\\.?\\s*p\\.?\\s*o\\.?)\\s*(?:no\\.?|number|num\\.?|#)",
  );

  return {
    po_number: optional(poNumber),
    po_date: null,
    reference: null,
    quotation_ref: null,
    project_id: null,
    currency: null,
    customer: extractBuyer(lines, own, type),
    items: itemData(lines, own, type),
    discount: null,
    vat_rate: null,
    vat_amount: null,
    subtotal: null,
    grand_total: null,
    delivery_address: null,
    delivery_date: null,
    payment_terms: null,
    notes: null,
    page_count: pageCount,
  };
}
