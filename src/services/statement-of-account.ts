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
