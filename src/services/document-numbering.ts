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

const ROMAN_MONTHS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

function monthParts(date: string) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(date);
  const year = Number(match?.[1]);
  const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12) throw new Error("Enter a valid document date.");
  return {
    month: ROMAN_MONTHS[month - 1],
    year: String(year).slice(-2),
  };
}

export function documentNumberPrefix(type: DocType, date: string) {
  const parts = monthParts(date);
  return `${DOCUMENT_NUMBER_PREFIXES[type]}${parts.month}-${parts.year}-`;
}

export function formatDocumentNumber(type: DocType, date: string, serial: number | string) {
  const digits = String(serial);
  if (!/^\d{1,4}$/.test(digits)) {
    throw new Error("The document serial must be between 0001 and 9999.");
  }
  const value = Number(digits);
  if (value < 1 || value > 9999) {
    throw new Error("The document serial must be between 0001 and 9999.");
  }
  return `${documentNumberPrefix(type, date)}${String(value).padStart(4, "0")}`;
}

export function documentSerial(number: string): number | null {
  const match = /(\d+)$/.exec(number);
  if (!match) return null;
  const serial = Number(match[1]);
  return Number.isInteger(serial) && serial >= 1 && serial <= 9999 ? serial : null;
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
    throw new Error("This document has no valid four-digit serial to preserve.");
  }
  return formatDocumentNumber(type, date, serial);
}

export function nextDocumentNumber(type: DocType, date: string, existing: string[]) {
  const max = existing.reduce((highest, number) => {
    const serial = documentSerial(number);
    return serial === null ? highest : Math.max(highest, serial);
  }, 0);
  if (max >= 9999) {
    throw new Error(`The ${type.replace("_", " ")} serial range is exhausted (9999).`);
  }
  return formatDocumentNumber(type, date, max + 1);
}

export function documentCode(type: DocType) {
  return DOCUMENT_CODES[type];
}
