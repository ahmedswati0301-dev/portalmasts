import type { DocType } from "@/types";

export const DOCUMENT_NUMBER_PREFIXES: Record<DocType, string> = {
  tax_invoice: "MASTS-INV-",
  quotation: "MASTS-QT-",
  delivery_note: "MASTS-DN-",
};

const DOCUMENT_CODES: Record<DocType, string> = {
  tax_invoice: "INV",
  quotation: "QT",
  delivery_note: "DN",
};

function dateParts(date: string) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12) throw new Error("Enter a valid document date.");
  return { yearPart: String(year).slice(-2), month };
}

export function documentNumberPrefix(type: DocType, date: string) {
  const { yearPart, month } = dateParts(date);
  if (type === "tax_invoice") {
    return `${DOCUMENT_NUMBER_PREFIXES[type]}${yearPart}-${ROMAN_MONTHS[month - 1]}-`;
  }
  return `${DOCUMENT_NUMBER_PREFIXES[type]}${yearPart}-`;
}

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
] as const;

export function formatDocumentNumber(type: DocType, date: string, serial: number | string) {
  const digits = String(serial);
  if (!/^\d{1,5}$/.test(digits)) {
    throw new Error("The document serial must be between 00001 and 99999.");
  }
  const value = Number(digits);
  if (value < 1 || value > 99999) {
    throw new Error("The document serial must be between 00001 and 99999.");
  }
  return `${documentNumberPrefix(type, date)}${String(value).padStart(5, "0")}`;
}

export function documentSerial(number: string): number | null {
  const match = /(\d+)$/.exec(number);
  if (!match) return null;
  const serial = Number(match[1]);
  return Number.isInteger(serial) && serial >= 1 && serial <= 99999 ? serial : null;
}

export function isDocumentNumberForDate(type: DocType, date: string, number: string) {
  const serial = documentSerial(number);
  if (serial === null) return false;
  try {
    return number === formatDocumentNumber(type, date, serial);
  } catch {
    return false;
  }
}

export function updateDocumentNumberDate(type: DocType, number: string, date: string) {
  const serial = documentSerial(number);
  if (serial === null) {
    throw new Error("This document has no valid serial to preserve.");
  }
  return formatDocumentNumber(type, date, serial);
}

export function nextDocumentNumber(type: DocType, date: string, existing: string[]) {
  const yearPrefix =
    type === "tax_invoice" ? documentNumberPrefix(type, date) : null;
  const candidates =
    yearPrefix === null ? existing : existing.filter((number) => number.startsWith(yearPrefix));
  const max = candidates.reduce((highest, number) => {
    const serial = documentSerial(number);
    return serial === null ? highest : Math.max(highest, serial);
  }, 0);
  if (max >= 99999) {
    throw new Error(`The ${type.replace("_", " ")} serial range is exhausted (99999).`);
  }
  return formatDocumentNumber(type, date, max + 1);
}

export function documentCode(type: DocType) {
  return DOCUMENT_CODES[type];
}
