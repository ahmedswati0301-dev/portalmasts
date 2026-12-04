import type { DocumentRecord, FinancialInvoice, LineItem } from "@/types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const lineAmount = (item: Pick<LineItem, "qty" | "unitPrice">) =>
  round2((item.qty || 0) * (item.unitPrice || 0));

export function documentTotals(doc: Pick<DocumentRecord, "items" | "vatPercent">) {
  const subtotal = round2(doc.items.reduce((sum, item) => sum + lineAmount(item), 0));
  const vat = round2((subtotal * (doc.vatPercent || 0)) / 100);
  const total = round2(subtotal + vat);
  const totalQty = doc.items.reduce((sum, item) => sum + (item.qty || 0), 0);
  return { subtotal, vat, total, totalQty };
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

export const formatMoney = (n: number, currency: string) => `${currency} ${formatNumber(n)}`;

const ONES = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function below1000(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds) parts.push(`${ONES[hundreds] ?? ""} Hundred`);
  if (rest) {
    if (rest < 20) parts.push(ONES[rest] ?? "");
    else {
      const unit = rest % 10;
      parts.push(`${TENS[Math.floor(rest / 10)] ?? ""}${unit ? ` ${ONES[unit] ?? ""}` : ""}`);
    }
  }
  return parts.join(" ");
}

export function integerToWords(n: number): string {
  if (n === 0) return "Zero";
  const groups: string[] = [];
  let remaining = Math.floor(Math.abs(n));
  let scale = 0;
  while (remaining > 0) {
    const chunk = remaining % 1000;
    if (chunk) groups.unshift(`${below1000(chunk)} ${SCALES[scale] ?? ""}`.trim());
    remaining = Math.floor(remaining / 1000);
    scale += 1;
  }
  return groups.join(" ");
}

/** "UAE Dirhams Twelve Thousand Seven Hundred Fifty Seven and Fifty Fils Only" for AED. */
export function amountInWords(amount: number, currency: string): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  if (currency.toUpperCase() === "AED") {
    const main = `UAE Dirhams ${integerToWords(whole)}`;
    return fraction ? `${main} and ${integerToWords(fraction)} Fils Only` : `${main} Only`;
  }
  const main = `${currency} ${integerToWords(whole)}`;
  return fraction ? `${main} and ${String(fraction).padStart(2, "0")}/100 Only` : `${main} Only`;
}

/** Next serial for a prefix: highest trailing number already used with that prefix, plus one. */
export function nextDocumentNumber(prefix: string, existing: string[]): string {
  let max = 0;
  for (const number of existing) {
    if (!number.toUpperCase().startsWith(prefix.toUpperCase())) continue;
    const match = /(\d+)\s*$/.exec(number);
    if (match?.[1]) max = Math.max(max, parseInt(match[1], 10));
  }
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
}

export interface PnlSummary {
  count: number;
  invoiceAmount: number;
  costBeforeVat: number;
  vat: number | null;
  costInclVat: number | null;
  profit: number;
  /** Profit as a percentage of invoice amount */
  margin: number;
}

export const invoiceVat = (r: Pick<FinancialInvoice, "vatAmount">) =>
  r.vatAmount === null ? 0 : round2(r.vatAmount);

export const financialProfit = (record: Pick<FinancialInvoice, "profitLoss">) =>
  round2(record.profitLoss);

export function pnlSummary(records: FinancialInvoice[]): PnlSummary {
  const finalized = records.filter((r) => r.status === "finalized");
  const invoiceAmount = round2(finalized.reduce((s, r) => s + r.invoiceAmount, 0));
  const costBeforeVat = round2(finalized.reduce((s, r) => s + r.costBeforeVat, 0));
  const vatIsComplete = finalized.every((r) => r.vatAmount !== null);
  const vat = vatIsComplete ? round2(finalized.reduce((s, r) => s + invoiceVat(r), 0)) : null;
  const allInputVatKnown = finalized.every((r) => r.inputVatAmount !== null);
  const inputVat = round2(finalized.reduce((s, r) => s + (r.inputVatAmount ?? 0), 0));
  const costInclVat = allInputVatKnown ? round2(costBeforeVat + inputVat) : null;
  const profit = round2(finalized.reduce((s, r) => s + financialProfit(r), 0));
  const margin = invoiceAmount ? round2((profit / invoiceAmount) * 100) : 0;
  return {
    count: finalized.length,
    invoiceAmount,
    costBeforeVat,
    vat,
    costInclVat,
    profit,
    margin,
  };
}

export const monthKey = (isoDate: string) => isoDate.slice(0, 7);

export function pnlByMonth(records: FinancialInvoice[]) {
  const map = new Map<string, FinancialInvoice[]>();
  for (const record of records.filter((r) => r.status === "finalized")) {
    const key = monthKey(record.date);
    map.set(key, [...(map.get(key) ?? []), record]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, rows]) => ({ month, ...pnlSummary(rows) }));
}

export function formatLongDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatMonth(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** dd/mm/yyyy, as printed beside signatures */
export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
}

export function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
