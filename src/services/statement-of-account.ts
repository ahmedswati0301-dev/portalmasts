import { documentTotals, round2 } from "@/services/calc";
import type { DocumentRecord, ProfitLossPaymentStatus, ProfitLossRecord } from "@/types";

export type StatementPaymentFilter = "all" | ProfitLossPaymentStatus;

export interface StatementInvoice {
  document: DocumentRecord;
  amount: number;
  paymentStatus: ProfitLossPaymentStatus | "unrecorded";
}

export interface StatementInvoiceFilters {
  fromDate?: string;
  toDate?: string;
  paymentStatus: StatementPaymentFilter;
}

export interface ManualStatementEntry {
  id: string;
  invoiceDate: string;
  invoiceNumber: string;
  poNumber: string;
  amount: number;
}

function documentFromProfitLossRecord(record: ProfitLossRecord): DocumentRecord {
  return {
    id: `profit-loss-${record.id}`,
    type: "tax_invoice",
    number: record.invoiceNumber,
    date: record.invoiceDate,
    poNumber: record.poNumber,
    reference: "",
    paymentTerms: "",
    validity: "",
    customer: {
      name: record.customerName,
      address: "",
      attention: "",
      trn: record.customerTrn,
      phone: "",
      email: "",
    },
    deliveryLocation: "",
    items: [],
    vatPercent: 0,
    currency: "AED",
    notes: "",
    costBeforeVat: 0,
    status: "finalized",
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function getStatementInvoices(
  documents: DocumentRecord[],
  records: ProfitLossRecord[],
): StatementInvoice[] {
  const finalized = documents.filter(
    (document) => document.type === "tax_invoice" && document.status === "finalized",
  );
  const matchedRecordIds = new Set<string>();
  const invoiceStatements = finalized.map((document) => {
    const record =
      records.find((item) => item.linkedInvoiceId === document.id) ??
      records.find(
        (item) =>
          !item.linkedInvoiceId &&
          item.invoiceNumber.trim().toLocaleLowerCase() ===
            document.number.trim().toLocaleLowerCase(),
      );
    if (record) matchedRecordIds.add(record.id);
    const paymentStatus: StatementInvoice["paymentStatus"] = record?.paymentStatus ?? "unrecorded";
    return {
      document,
      amount: documentTotals(document).total,
      paymentStatus,
    };
  });
  const standaloneStatements = records
    .filter((record) => !matchedRecordIds.has(record.id))
    .map((record) => ({
      document: documentFromProfitLossRecord(record),
      amount: round2(record.invoiceAmount),
      paymentStatus: record.paymentStatus,
    }));

  return [...invoiceStatements, ...standaloneStatements].sort(
    (a, b) =>
      b.document.date.localeCompare(a.document.date) ||
      a.document.number.localeCompare(b.document.number),
  );
}

export function filterStatementInvoices(
  invoices: StatementInvoice[],
  filters: StatementInvoiceFilters,
): StatementInvoice[] {
  if (filters.fromDate && filters.toDate && filters.fromDate > filters.toDate) return [];

  return invoices.filter(({ document, paymentStatus }) => {
    const matchesDate =
      (!filters.fromDate || document.date >= filters.fromDate) &&
      (!filters.toDate || document.date <= filters.toDate);
    const matchesStatus =
      filters.paymentStatus === "all" || paymentStatus === filters.paymentStatus;
    return matchesDate && matchesStatus;
  });
}

export function totalStatementInvoices(invoices: StatementInvoice[]): number {
  return round2(invoices.reduce((total, invoice) => total + invoice.amount, 0));
}

export function manualEntryToStatementInvoice(entry: ManualStatementEntry): StatementInvoice {
  const now = new Date().toISOString();
  return {
    document: {
      id: entry.id,
      type: "tax_invoice",
      number: entry.invoiceNumber,
      date: entry.invoiceDate,
      poNumber: entry.poNumber,
      reference: "",
      paymentTerms: "",
      validity: "",
      customer: {
        name: "",
        address: "",
        attention: "",
        trn: "",
        phone: "",
        email: "",
      },
      deliveryLocation: "",
      items: [],
      vatPercent: 0,
      currency: "AED",
      notes: "",
      costBeforeVat: 0,
      status: "finalized",
      createdAt: now,
      updatedAt: now,
    },
    amount: round2(entry.amount),
    paymentStatus: "unrecorded",
  };
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function statementDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(Math.round((value - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
  }
  const raw = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(raw);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return "";
}

function statementAmount(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return round2(value);
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(parsed) ? round2(parsed) : 0;
  }
  return 0;
}

function rowToEntry(headers: unknown[], row: unknown[]): ManualStatementEntry | null {
  const normalized = headers.map(normalizeHeader);
  const dateIndex = normalized.findIndex((header) =>
    ["invoicedate", "date"].includes(header),
  );
  const invoiceIndex = normalized.findIndex((header) =>
    ["invoiceno", "invoicenumber", "invoice"].includes(header),
  );
  const poIndex = normalized.findIndex((header) =>
    ["ponumber", "po", "purchaseorder"].includes(header),
  );
  const amountIndex = normalized.findIndex((header) =>
    ["amount", "amountaed", "grandtotal", "total"].includes(header),
  );
  if (dateIndex < 0 || amountIndex < 0) return null;
  const date = statementDate(row[dateIndex]);
  const amount = statementAmount(row[amountIndex]);
  if (!date || amount <= 0) return null;
  return {
    id: `manual-${crypto.randomUUID()}`,
    invoiceDate: date,
    invoiceNumber: String(row[invoiceIndex] ?? "").trim(),
    poNumber: String(row[poIndex] ?? "").trim(),
    amount,
  };
}

export async function buildStatementTemplateWorkbook(): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Document Studio";
  const sheet = workbook.addWorksheet("SOA Entries");
  sheet.columns = [
    { header: "Invoice Date", width: 18 },
    { header: "Invoice No.", width: 22 },
    { header: "PO Number", width: 22 },
    { header: "Amount (AED)", width: 18 },
  ];
  sheet.addRow(["2026-12-17", "INV-001", "PO-001", 1000]);
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1D3A78" },
  };
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getColumn(1).numFmt = "dd-mmm-yyyy";
  sheet.getColumn(4).numFmt = "#,##0.00";
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function csvRows(text: string): unknown[][] {
  const rows: unknown[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  if (typeof file.arrayBuffer === "function") {
    return new TextDecoder().decode(await file.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("The file could not be read."));
    reader.readAsText(file);
  });
}

export async function parseStatementWorkbook(file: File): Promise<ManualStatementEntry[]> {
  const name = file.name.toLocaleLowerCase();
  let rows: unknown[][];
  if (name.endsWith(".csv")) {
    rows = csvRows(await readFileText(file));
  } else {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];
    rows = sheet.getSheetValues().slice(1).filter((row): row is unknown[] => Array.isArray(row));
  }
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows
    .slice(1)
    .map((row) => rowToEntry(headers, row))
    .filter((entry): entry is ManualStatementEntry => entry !== null);
}
