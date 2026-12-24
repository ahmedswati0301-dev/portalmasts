import type { ExtractedFields, ExtractedItem, OwnCompany, TextLine, TextSegment } from "./types";
import type { DocType } from "@/types";

/** Segments on one line are joined with this gap so regexes can stop at column boundaries. */
const GAP = "   ";

export const lineText = (line: TextLine) => line.segments.map((s) => s.text).join(GAP);

export const linesToText = (lines: TextLine[]) => lines.map(lineText).join("\n");

/**
 * Turns layout-preserving plain text (columns separated by 3+ spaces) into positioned lines.
 * Used for pasted text and as the fallback when no word positions are available.
 */
export function linesFromLayoutText(text: string): TextLine[] {
  const rows = text.split(/\r?\n/);
  const width = Math.max(1, ...rows.map((r) => r.length));
  const lines: TextLine[] = [];
  for (const row of rows) {
    const segments: TextSegment[] = [];
    const re = /\S+(?: {1,2}\S+)*/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(row))) {
      segments.push({
        x0: match.index / width,
        x1: (match.index + match[0].length) / width,
        text: match[0],
      });
    }
    if (segments.length) lines.push({ segments });
  }
  return lines;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE_RE = new RegExp(
  `(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[\\/.\\-]\\d{1,2}[\\/.\\-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?[\\s\\-]+${MONTH_RE}\\.?,?[\\s\\-]+\\d{2,4}|${MONTH_RE}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})`,
  "i",
);

const pad = (n: number) => String(n).padStart(2, "0");
const fullYear = (y: number) => (y < 100 ? 2000 + y : y);

function toIso(y: number, m: number, d: number): string {
  if (m < 1 || m > 12 || d < 1 || d > 31) return "";
  const date = new Date(Date.UTC(fullYear(y), m - 1, d));
  if (
    date.getUTCFullYear() !== fullYear(y) ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  )
    return "";
  return `${fullYear(y)}-${pad(m)}-${pad(d)}`;
}

/** Normalises the common date spellings to yyyy-mm-dd; day comes first in numeric dates. */
export function parseDate(raw: string): string {
  const value = raw.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(value);
  if (m) return toIso(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]+)\.?,?[\s-]+(\d{2,4})$/i.exec(value);
  if (m) {
    const month = MONTHS.indexOf((m[2] ?? "").slice(0, 3).toLowerCase()) + 1;
    return toIso(Number(m[3]), month, Number(m[1]));
  }
  m = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(value);
  if (m) {
    const month = MONTHS.indexOf((m[1] ?? "").slice(0, 3).toLowerCase()) + 1;
    return toIso(Number(m[3]), month, Number(m[2]));
  }
  return "";
}

const NUMERIC = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
const toNumber = (token: string) => parseFloat(token.replace(/,/g, ""));
const UOM =
  /^(?:nos?|pcs?|pieces?|ea|each|sets?|kgs?|mtrs?|meters?|metres?|ltrs?|lit(?:er|re)s?|box(?:es)?|rolls?|lots?|units?|jobs?|ls|pairs?|sqm|sqft|hrs?|hours?|days?|months?|pkts?|packs?|bags?|drums?|cans?|bottles?|ctns?|cartons?|lengths?|sheets?|tons?|trips?)\.?$/i;

const HEADER_RE = /(desc|particular|item)/i;
const HEADER_QTY_RE = /\b(qty|quantity|qnty)\b/i;
const TABLE_END_RE =
  /^(?:sub\s*-?\s*total|total|grand\s*total|net\s*total|vat|amount\s+in\s+words|terms|additional|notes?\b|remarks|delivered\s+by|received\s+by|prepared\s+by|authori[sz]ed|bank\s+details|payment\s+terms|for\s+\S)/i;
const CUSTOMER_LABEL_RE =
  /(bill(?:ed)?\s*to|deliver(?:ed)?\s*to|ship(?:ped)?\s*to|sold\s*to|quotation\s*to|quote\s*to|invoice(?:d)?\s*to|customer|client|buyer|consignee|m\/s)/i;
const LOCATION_LABEL_RE =
  /(delivery\s*(?:location|address|site)|site\s*(?:location|address)|ship(?:ping)?\s*address)/i;
const COMPANY_SUFFIX_RE =
  /^(?:l\.?l\.?c\.?|pjsc|psc|fze|fzco|fz-?llc|ltd\.?|co\.?|est\.?|inc\.?|company|services\s+l\.?l\.?c\.?)$/i;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function firstMatch(texts: string[], re: RegExp, accept?: (value: string) => boolean): string {
  for (const text of texts) {
    const m = re.exec(text);
    const value = clean(m?.[1] ?? "");
    if (value && (!accept || accept(value))) return value;
  }
  return "";
}

/** Text found under a heading, restricted to the heading's own column. */
function readColumn(
  lines: TextLine[],
  labelRe: RegExp,
  stopAt: number,
  preferredLabelRe?: RegExp,
): string[] {
  for (let i = 0; i < Math.min(lines.length, stopAt); i++) {
    const segments = lines[i]?.segments ?? [];
    const preferredIndex = preferredLabelRe
      ? segments.findIndex(
          (s) =>
            preferredLabelRe.test(s.text) &&
            !/ship|deliver/i.test(s.text) &&
            s.text.length < 48 &&
            !/supplier|seller/i.test(s.text),
        )
      : -1;
    const index =
      preferredIndex >= 0
        ? preferredIndex
        : segments.findIndex(
            (s) =>
              labelRe.test(s.text) &&
              s.text.length < 48 &&
              !/delivered\s+by|supplier|seller/i.test(s.text),
          );
    const label = segments[index];
    if (!label) continue;
    const left = label.x0 - 0.015;
    const right = segments[index + 1]?.x0 ?? 2;
    const out: string[] = [];
    // A value on the heading's own line, after the colon ("Customer: ACME LLC").
    const inline = clean(
      label.text
        .replace(labelRe, "")
        .replace(/^[\s()a-z]*:/i, "")
        .replace(/^[\s:.\-–)(]+/, ""),
    );
    if (inline && /:/.test(label.text)) out.push(inline);
    let misses = 0;
    for (let j = i + 1; j < Math.min(lines.length, stopAt) && out.length < 8; j++) {
      const inColumn = (lines[j]?.segments ?? []).filter((s) => {
        const center = (s.x0 + s.x1) / 2;
        return center >= left && center < right - 0.005;
      });
      if (!inColumn.length) {
        misses += 1;
        if (misses >= 2 || out.length === 0) break;
        continue;
      }
      misses = 0;
      out.push(clean(inColumn.map((s) => s.text).join(" ")));
    }
    if (out.length) return out;
  }
  return [];
}

interface ParsedRow {
  item: ExtractedItem;
  amount: number;
}

interface ItemColumns {
  code: number;
  description: number;
  department: number;
  qty: number;
  uom: number;
  unitPrice: number;
  amount: number;
}

function findHeaderColumn(lines: TextLine[], start: number, pattern: RegExp): number {
  for (let i = start; i < Math.min(lines.length, start + 3); i++) {
    const segment = lines[i]?.segments.find((s) => pattern.test(s.text));
    if (segment) return segment.x0;
  }
  return -1;
}

function findItemColumns(lines: TextLine[], start: number): ItemColumns | null {
  const columns = {
    code: findHeaderColumn(lines, start, /item\s*(?:number|no\.?|code)|\bsku\b|\bcode\b/i),
    description: findHeaderColumn(lines, start, /\bdesc(?:ription)?\b|particular/i),
    qty: findHeaderColumn(lines, start, /\b(?:qty|quantity|qnty)\b/i),
    uom: findHeaderColumn(lines, start, /\buom\b|unit\s+of\s+measure/i),
    unitPrice: findHeaderColumn(lines, start, /unit\s*price|unit\s*rate/i),
    department: findHeaderColumn(lines, start, /\bdepartment\b/i),
    amount: findHeaderColumn(lines, start, /^\s*amount\b/i),
  };
  return [
    columns.code,
    columns.description,
    columns.qty,
    columns.uom,
    columns.unitPrice,
    columns.amount,
  ].every((x) => x >= 0)
    ? columns
    : null;
}

function parsePositionedRow(line: TextLine, columns: ItemColumns): ParsedRow | null {
  const between = (from: number, to: number) =>
    clean(
      line.segments
        .filter((segment) => {
          const center = (segment.x0 + segment.x1) / 2;
          return center >= from && center < to;
        })
        .map((segment) => segment.text)
        .join(" "),
    );
  const code = between(columns.code, columns.description);
  const descriptionEnd =
    columns.department > columns.description && columns.department < columns.qty
      ? columns.department
      : columns.qty;
  const description = between(columns.description, descriptionEnd);
  const qtyText = between(columns.qty, columns.uom);
  const uom = between(columns.uom, columns.unitPrice);
  const priceText = between(columns.unitPrice, columns.amount);
  const amountText = between(columns.amount, 2);
  const numberIn = (text: string) => {
    const token = text.match(/-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/)?.[0];
    return token ? toNumber(token) : 0;
  };
  const qty = numberIn(qtyText);
  if (!qty || (!code && !description)) return null;
  return {
    item: {
      code: /^[A-Za-z0-9][\w./-]*$/.test(code) ? code : "",
      description,
      qty,
      uom,
      unitPrice: numberIn(priceText),
      amount: numberIn(amountText),
    },
    amount: numberIn(amountText),
  };
}

function parseRow(text: string, hasPrice: boolean, hasCode: boolean): ParsedRow | null {
  const tokens = clean(text).split(" ");
  const tail: string[] = [];
  while (tokens.length && tail.length < 6) {
    const last = tokens[tokens.length - 1] ?? "";
    if (!NUMERIC.test(last) && !UOM.test(last)) break;
    tail.unshift(last);
    tokens.pop();
  }
  const uom = tail.find((t) => UOM.test(t)) ?? "";
  const numbers = tail.filter((t) => NUMERIC.test(t));
  const wanted = hasPrice ? Math.min(numbers.length, 3) : Math.min(numbers.length, 1);
  if (wanted === 0) return null;
  // Numbers the row did not need (a leading "#") go back in front of the description.
  const used = numbers.slice(numbers.length - wanted).map(toNumber);
  const head = [...tokens, ...numbers.slice(0, numbers.length - wanted)];
  const hadIndex = /^\d{1,3}[.)]?$/.test(head[0] ?? "");
  if (hadIndex) head.shift();
  if (!uom && used.length < 2 && !hadIndex) return null;

  const qty = used[0] ?? 0;
  let unitPrice = 0;
  let amount = 0;
  if (used.length === 3) {
    unitPrice = used[1] ?? 0;
    amount = used[2] ?? 0;
  } else if (used.length === 2) {
    unitPrice = used[1] ?? 0;
  }
  let code = "";
  const first = head[0] ?? "";
  const looksLikeCode = /\d/.test(first) && /^[A-Za-z0-9][\w\-/.]{2,}$/.test(first);
  if (looksLikeCode && (hasCode || /^[A-Z]{1,6}[-/]?\d{3,}/.test(first))) {
    code = first;
    head.shift();
  }
  return { item: { code, description: head.join(" "), qty, uom, unitPrice, amount }, amount };
}

function parseItems(lines: TextLine[]): { items: ExtractedItem[]; start: number; end: number } {
  const texts = lines.map(lineText);
  const start = texts.findIndex((t) => HEADER_RE.test(t) && HEADER_QTY_RE.test(t));
  if (start < 0) return { items: [], start: -1, end: -1 };
  const header = texts[start] ?? "";
  const hasPrice = /(price|rate|amount|value)/i.test(header);
  const hasCode = /(code|part\s*no|sku|item\s*(?:no|number))/i.test(header);
  const columns = hasCode && hasPrice ? findItemColumns(lines, start) : null;

  const rows: ExtractedItem[] = [];
  let pending: string[] = [];
  let end = texts.length;
  for (let i = start + 1; i < texts.length; i++) {
    const text = clean(texts[i] ?? "");
    if (TABLE_END_RE.test(text)) {
      end = i;
      break;
    }
    if (rows.length && HEADER_RE.test(text) && HEADER_QTY_RE.test(text)) continue;
    if (!rows.length && /^(?:no\b|(?:excl|incl)\.?\s*vat\b)/i.test(text)) continue;
    const row = columns
      ? parsePositionedRow(lines[i] ?? { segments: [] }, columns)
      : parseRow(text, hasPrice, hasCode);
    if (row) {
      const before = pending;
      pending = [];
      if (rows.length && before.length) {
        const previous = rows[rows.length - 1];
        if (previous) previous.description = clean(`${previous.description} ${before.join(" ")}`);
        row.item.description = clean(row.item.description);
      } else {
        row.item.description = clean([...before, row.item.description].join(" "));
      }
      rows.push(row.item);
      continue;
    }
    const continuation = columns
      ? clean(
          (lines[i]?.segments ?? [])
            .filter(
              (segment) =>
                (segment.x0 + segment.x1) / 2 >= columns.description &&
                (segment.x0 + segment.x1) / 2 <
                  (columns.department > columns.description ? columns.department : columns.qty),
            )
            .map((segment) => segment.text)
            .join(" "),
        )
      : text;
    if (continuation) pending.push(continuation);
  }
  // Text left over after the last row belongs to it.
  const last = rows[rows.length - 1];
  if (last && pending.length) last.description = clean(`${last.description} ${pending.join(" ")}`);
  return {
    items: rows.filter((item) => item.description || item.code),
    start,
    end,
  };
}

const lastNumber = (text: string): number => {
  const matches = text.match(/-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g);
  const value = matches?.[matches.length - 1];
  return value ? toNumber(value) : 0;
};

const emptyFields = (): ExtractedFields => ({
  number: "",
  date: "",
  dueDate: "",
  poNumber: "",
  reference: "",
  paymentTerms: "",
  validity: "",
  customerName: "",
  customerAddress: "",
  customerTrn: "",
  customerAttention: "",
  customerPhone: "",
  customerEmail: "",
  deliveryLocation: "",
  notes: "",
  items: [],
  subtotal: 0,
  vat: 0,
  total: 0,
  vatPercent: 0,
  discount: 0,
});

const VALUE = "\\s*[:\\-–#.]*\\s*";
const TO_GAP = "(.+?)(?:\\s{3,}|$)";

/** Reads document fields out of positioned text lines. Pure: no I/O, safe to unit test. */
export function parseDocument(
  lines: TextLine[],
  own: OwnCompany,
  type: DocType = "tax_invoice",
): ExtractedFields {
  const fields = emptyFields();
  const texts = lines.map(lineText);
  const hasDigit = (v: string) => /\d/.test(v);
  const numberLabels: Record<DocType, string> = {
    tax_invoice: "(?:tax\\s*)?invoice",
    quotation: "(?:quotation|quote)",
    delivery_note: "(?:delivery\\s*note|dn)",
  };

  fields.number = firstMatch(
    texts,
    new RegExp(
      `(?:${numberLabels[type]}|document|doc)\\s*(?:no\\.?|number|num\\.?|#)${VALUE}([A-Za-z0-9][\\w\\-/]*)`,
      "i",
    ),
    hasDigit,
  );
  fields.poNumber = firstMatch(
    texts,
    new RegExp(
      `(?:\\bP\\.?O\\.?|purchase\\s*order|\\bLPO)(?![A-Za-z])(?!\\s*box)\\s*(?:/\\s*ref(?:erence)?\\.?)?\\s*(?:no\\.?|number|num\\.?|#)?${VALUE}([A-Za-z0-9][\\w\\-/]{2,})`,
      "i",
    ),
    hasDigit,
  );
  const reference = firstMatch(
    texts,
    new RegExp(
      `\\bref(?:erence)?\\.?\\s*(?:no\\.?|number|#)?${VALUE}([A-Za-z0-9][\\w\\-/]{2,})`,
      "i",
    ),
    hasDigit,
  );
  fields.reference = reference === fields.poNumber ? "" : reference;

  const dateLines = texts.filter((t) => !/signature|due\s*date/i.test(t));
  const dated = firstMatch(
    dateLines,
    new RegExp(
      `(?:invoice|document|quotation|quote|delivery)?\\s*date${VALUE}${DATE_RE.source}`,
      "i",
    ),
  );
  fields.date = parseDate(dated) || parseDate(firstMatch(dateLines, DATE_RE));
  if (type === "tax_invoice") {
    fields.dueDate = parseDate(
      firstMatch(texts, new RegExp(`due\\s*date${VALUE}${DATE_RE.source}`, "i")),
    );
  }

  if (type === "quotation") {
    fields.validity = firstMatch(
      texts,
      new RegExp(`valid(?:ity)?(?:\\s*(?:period|until|till))?\\s*:\\s*${TO_GAP}`, "i"),
    );
  }
  if (type !== "delivery_note") {
    fields.paymentTerms = firstMatch(
      texts,
      new RegExp(`payment(?:\\s*terms?)?\\s*:?\\s*${TO_GAP}`, "i"),
    ).replace(/^[\s:.\-–]+/, "");
  }
  if (type !== "delivery_note" && !fields.paymentTerms) {
    const at = texts.findIndex((t) => /^payment\s*terms?\s*:?\s*$/i.test(clean(t)));
    const next = at >= 0 ? clean(lines[at + 1]?.segments[0]?.text ?? "") : "";
    if (next && !TABLE_END_RE.test(next)) fields.paymentTerms = next;
  }

  const table = parseItems(lines);
  fields.items = table.items;
  const beforeTable = table.start >= 0 ? table.start : lines.length;

  // Customer block: name, address lines, and any TRN / contact rows inside it.
  const block = readColumn(
    lines,
    CUSTOMER_LABEL_RE,
    beforeTable,
    /\b(?:bill(?:ed)?\s*to|sold\s*to|quotation\s*to|quote\s*to|invoice(?:d)?\s*to|customer|client|buyer|consignee|m\/s)\b/i,
  ).filter((l) => norm(l) !== norm(own.name));
  const address: string[] = [];
  for (const [index, raw] of block.entries()) {
    const line = clean(raw);
    const trn = /\b(\d{15})\b/.exec(line)?.[1];
    const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(line)?.[0];
    if (
      /^(?:(?:customer|client|buyer)\s*)?(?:trn|tax\s*(?:registration|reg|id)|vat\s*(?:registration|reg|no)|registration\s*no)\b/i.test(
        line,
      )
    ) {
      if (trn && trn !== own.trn) fields.customerTrn = trn;
    } else if (email) {
      if (email.toLowerCase() !== own.email.toLowerCase()) fields.customerEmail = email;
    } else if (/^(?:attn|attention|contact\s*person|kind\s*attn)/i.test(line)) {
      fields.customerAttention = clean(line.replace(/^[a-z\s.]+[:\-–]?\s*/i, ""));
    } else if (
      /^(?:(?:buyer|customer|client)\s*)?(?:tel|phone|mob(?:ile)?|contact)\b/i.test(line)
    ) {
      const phone = /\+?\d[\d\s\-()]{6,}\d/.exec(line)?.[0] ?? "";
      if (phone && norm(phone) !== norm(own.phone)) fields.customerPhone = clean(phone);
    } else if (index === 0) {
      const companyAndAddress = /^(.+?\b(?:llc|pjsc|psc|fze|fzco|ltd|inc)\.?)\s*[,;]\s*(.+)$/i.exec(
        line,
      );
      if (companyAndAddress) {
        fields.customerName = clean(companyAndAddress[1] ?? "");
        address.push(clean(companyAndAddress[2] ?? ""));
      } else {
        fields.customerName = line;
      }
    } else if (
      index === 1 &&
      !address.length &&
      (COMPANY_SUFFIX_RE.test(line) || (line.length <= 6 && !/[\d,]/.test(line)))
    ) {
      // A company name wrapped onto a second line ("... Authority" / "PJSC").
      fields.customerName = `${fields.customerName} ${line}`;
    } else {
      address.push(line.replace(/^address\s*[:\-–]?\s*/i, ""));
    }
  }
  fields.customerAddress = address.filter(Boolean).join(", ");
  if (type === "delivery_note") {
    fields.deliveryLocation = readColumn(lines, LOCATION_LABEL_RE, beforeTable).join(", ");
  }

  // Totals, read from the lines after the table only on priced documents.
  for (const text of type === "delivery_note" ? [] : texts.slice(table.end >= 0 ? table.end : 0)) {
    const part = (re: RegExp) => {
      const m = re.exec(text);
      return m ? lastNumber(text.slice(m.index).split(/\s{3,}(?=[A-Za-z])/)[0] ?? "") : 0;
    };
    const isExcludingVat = /\b(?:total\s+)?amount\b.*\bexcl\.?\s*vat\b/i.test(text);
    if (!fields.subtotal)
      fields.subtotal = part(/sub\s*-?\s*total|total\s+amount\s*\(\s*excl\.?\s*vat/i);
    if (!fields.vat && !isExcludingVat) fields.vat = part(/\btax\s+amount\b|\bvat\b(?!\s*is)/i);
    if (!fields.total && !isExcludingVat)
      fields.total = part(/(?:grand|net)\s*total|total\s*amount|amount\s*due/i);
    if (!fields.vatPercent) {
      const vatRate = /\bvat\b[^0-9]{0,20}(\d{1,2}(?:\.\d+)?)\s*%/i.exec(text)?.[1];
      if (vatRate) fields.vatPercent = Number(vatRate);
    }
    if (!fields.discount) fields.discount = part(/\bdiscount(?:\s+amount)?\b/i);
  }
  if (!fields.vatPercent && fields.subtotal > 0 && fields.vat > 0) {
    fields.vatPercent = Math.round((fields.vat / fields.subtotal) * 10000) / 100;
  }

  // Terms & conditions / additional instructions.
  const notesAt = texts.findIndex((t) =>
    /^(?:terms\s*(?:&|and)\s*conditions|additional\s+instructions|notes|remarks)\s*:?\s*$/i.test(
      clean(t),
    ),
  );
  if (notesAt >= 0) {
    const notes: string[] = [];
    for (const text of texts.slice(notesAt + 1)) {
      const line = clean(text).replace(/^[•\-*·▪■]\s*/, "");
      if (
        !line ||
        /^(?:for\s|delivered\s+by|received\s+by|accepted\s+by|authori[sz]ed|bank\s+details|payment\s+terms\s*:?\s*$|name\s*:|date\s*:)/i.test(
          line,
        )
      )
        break;
      notes.push(line);
      if (notes.length >= 12) break;
    }
    fields.notes = notes.join("\n");
  }
  return fields;
}

/** How many separate things were recognised — used to tell the user what was found. */
export function countFound(fields: ExtractedFields): number {
  const strings = [
    fields.number,
    fields.date,
    fields.dueDate,
    fields.poNumber,
    fields.reference,
    fields.paymentTerms,
    fields.validity,
    fields.customerName,
    fields.customerAddress,
    fields.customerTrn,
    fields.customerAttention,
    fields.customerPhone,
    fields.customerEmail,
    fields.deliveryLocation,
  ];
  return (
    strings.filter(Boolean).length +
    fields.items.length +
    [fields.subtotal, fields.vat, fields.total, fields.vatPercent, fields.discount].filter(
      (value) => value > 0,
    ).length
  );
}
