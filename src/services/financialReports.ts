import { documentTotals, monthKey, round2 } from "@/services/calc";
import type { DocumentRecord } from "@/types";

export interface MonthlyRevenueRow {
  month: string;
  invoiceCount: number;
  revenue: number;
  vat: number;
  grandTotal: number;
  previousRevenue: number;
  changePercent: number | null;
}

export interface VatInvoiceRow {
  number: string;
  date: string;
  customer: string;
  taxableSales: number;
  vatRate: number;
  vat: number;
  total: number;
}

export interface CustomerSalesRow {
  customer: string;
  invoiceCount: number;
  sales: number;
  vat: number;
  revenue: number;
}

export interface ItemProfitabilityRow {
  code: string;
  description: string;
  quantity: number;
  sellingValue: number;
  cost: number | null;
  profit: number | null;
  margin: number | null;
}

export interface CostRevenueRow {
  month: string;
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
}

export function finalizedInvoices(records: DocumentRecord[]): DocumentRecord[] {
  return records.filter((record) => record.type === "tax_invoice" && record.status === "finalized");
}

export function monthlyRevenue(records: DocumentRecord[]): MonthlyRevenueRow[] {
  const grouped = new Map<string, DocumentRecord[]>();
  for (const invoice of finalizedInvoices(records)) {
    const key = monthKey(invoice.date);
    grouped.set(key, [...(grouped.get(key) ?? []), invoice]);
  }
  const monthly = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, invoices]) => ({
      month,
      invoiceCount: invoices.length,
      revenue: round2(invoices.reduce((sum, invoice) => sum + documentTotals(invoice).subtotal, 0)),
      vat: round2(invoices.reduce((sum, invoice) => sum + documentTotals(invoice).vat, 0)),
      grandTotal: round2(invoices.reduce((sum, invoice) => sum + documentTotals(invoice).total, 0)),
    }));
  return monthly.map((row, index) => {
    const previousMonth = new Date(
      Number(row.month.slice(0, 4)),
      Number(row.month.slice(5, 7)) - 2,
      1,
    );
    const previousKey = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, "0")}`;
    const previousRevenue = monthly.find((item) => item.month === previousKey)?.revenue ?? 0;
    const previousCalendar = monthly[index - 1];
    const previousValue =
      previousCalendar?.month === previousKey ? previousCalendar.revenue : previousRevenue;
    return {
      ...row,
      previousRevenue: previousValue,
      changePercent: previousValue
        ? round2(((row.revenue - previousValue) / previousValue) * 100)
        : null,
    };
  });
}

export function vatSummary(records: DocumentRecord[]): VatInvoiceRow[] {
  return finalizedInvoices(records)
    .map((invoice) => {
      const totals = documentTotals(invoice);
      return {
        number: invoice.number,
        date: invoice.date,
        customer: invoice.customer.name,
        taxableSales: totals.subtotal,
        vatRate: invoice.vatPercent,
        vat: totals.vat,
        total: totals.total,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
}

export function customerSales(records: DocumentRecord[]): CustomerSalesRow[] {
  const grouped = new Map<string, CustomerSalesRow>();
  for (const invoice of finalizedInvoices(records)) {
    const key = invoice.customer.name.trim() || "Unnamed customer";
    const totals = documentTotals(invoice);
    const current = grouped.get(key) ?? {
      customer: key,
      invoiceCount: 0,
      sales: 0,
      vat: 0,
      revenue: 0,
    };
    current.invoiceCount += 1;
    current.sales = round2(current.sales + totals.subtotal);
    current.vat = round2(current.vat + totals.vat);
    current.revenue = round2(current.revenue + totals.total);
    grouped.set(key, current);
  }
  return [...grouped.values()].sort(
    (a, b) => b.sales - a.sales || a.customer.localeCompare(b.customer),
  );
}

export function itemProfitability(records: DocumentRecord[]): ItemProfitabilityRow[] {
  const grouped = new Map<
    string,
    {
      code: string;
      description: string;
      quantity: number;
      sellingValue: number;
      cost: number;
      hasUnknownCost: boolean;
    }
  >();
  for (const invoice of finalizedInvoices(records)) {
    for (const item of invoice.items) {
      const code = item.code.trim() || "—";
      const description = item.description.trim() || "Unspecified item";
      const key = `${code}\u0000${description}`;
      const current = grouped.get(key) ?? {
        code,
        description,
        quantity: 0,
        sellingValue: 0,
        cost: 0,
        hasUnknownCost: false,
      };
      current.quantity = round2(current.quantity + item.qty);
      current.sellingValue = round2(current.sellingValue + item.qty * item.unitPrice);
      if (item.unitCost === null || item.unitCost === undefined) current.hasUnknownCost = true;
      else current.cost = round2(current.cost + item.qty * item.unitCost);
      grouped.set(key, current);
    }
  }
  return [...grouped.values()]
    .map((item) => {
      const cost = item.hasUnknownCost ? null : item.cost;
      const profit = cost === null ? null : round2(item.sellingValue - cost);
      return {
        code: item.code,
        description: item.description,
        quantity: item.quantity,
        sellingValue: item.sellingValue,
        cost,
        profit,
        margin:
          profit === null || item.sellingValue === 0
            ? null
            : round2((profit / item.sellingValue) * 100),
      };
    })
    .sort((a, b) => b.sellingValue - a.sellingValue || a.description.localeCompare(b.description));
}

export function costVsRevenue(records: DocumentRecord[]): CostRevenueRow[] {
  return monthlyRevenue(records).map((month) => {
    const invoices = finalizedInvoices(records).filter(
      (invoice) => monthKey(invoice.date) === month.month,
    );
    const revenue = month.revenue;
    const cost = round2(invoices.reduce((sum, invoice) => sum + invoice.costBeforeVat, 0));
    const profit = round2(revenue - cost);
    return {
      month: month.month,
      revenue,
      cost,
      profit,
      margin: revenue ? round2((profit / revenue) * 100) : 0,
    };
  });
}
