import type { FinancialInvoice } from "@/types";
import { financialProfit, pnlSummary } from "@/services/calc";
import { addCompanyLogo } from "./export-financial";
import {
  enableTableFilter,
  reportFormats,
  styleExecutiveSummary,
  styleReportSheet,
  styleTableHeader,
  styleTableRows,
} from "./styles";

/** Builds the Profit & Loss workbook in the browser and returns it as a file. */
export async function buildPnlWorkbook(
  records: FinancialInvoice[],
  periodLabel: string,
  currency: string,
  company: { name: string; logo: string },
): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = company.name;
  const summaryValues = pnlSummary(records);
  const summary = workbook.addWorksheet("Executive Summary");
  summary.columns = [{ width: 36 }, { width: 24 }];
  styleReportSheet(summary, "Profit & Loss Summary", periodLabel, currency, 2, company.name);
  summary.addRow(["Financial KPI", "Value"]);
  styleTableHeader(summary, 6, 2);
  const summaryRows: Array<[string, number | string]> = [
    ["Financial records", summaryValues.count],
    ["Invoice amount", summaryValues.invoiceAmount],
    ["Cost before VAT", summaryValues.costBeforeVat],
    ["Recorded output VAT", summaryValues.vat ?? "Incomplete"],
    ["Cost including input VAT", summaryValues.costInclVat ?? "Not recorded"],
    ["Gross profit / loss", summaryValues.profit],
    ["Profit margin", summaryValues.margin / 100],
  ];
  for (const row of summaryRows) summary.addRow(row);
  styleTableRows(summary, 7, summary.rowCount, 2);
  styleExecutiveSummary(summary, 7, summary.rowCount);
  for (const row of [9, 10, 11, 12, 13])
    summary.getCell(row, 2).numFmt = reportFormats.money(currency);
  summary.getCell(14, 2).numFmt = reportFormats.percent;

  const details = workbook.addWorksheet("Invoice Details");
  const headers = [
    "Invoice No.",
    "Date",
    "Customer",
    "Source",
    "Invoice amount",
    "Cost before VAT",
    "Output VAT",
    "Input VAT",
    "Profit / loss",
    "Margin",
  ];
  details.columns = [22, 18, 38, 20, 22, 22, 18, 18, 22, 14].map((width) => ({ width }));
  styleReportSheet(
    details,
    "Finalized Invoice Details",
    periodLabel,
    currency,
    headers.length,
    company.name,
  );
  details.addRow(headers);
  styleTableHeader(details, 6, headers.length);
  for (const record of [...records].sort((a, b) => a.date.localeCompare(b.date))) {
    const profit = financialProfit(record);
    details.addRow([
      record.invoiceNo,
      new Date(`${record.date}T00:00:00`),
      record.customer,
      record.source === "tax_invoice" ? "Tax Invoice" : "Manual P&L",
      record.invoiceAmount,
      record.costBeforeVat,
      record.vatAmount,
      record.inputVatAmount,
      profit,
      record.invoiceAmount ? profit / record.invoiceAmount : 0,
    ]);
  }
  const totalRow = details.addRow(["TOTAL", null, null, null, null, null, null, null, null, null]);
  for (const column of [5, 6, 7, 9]) {
    const letter = details.getColumn(column).letter;
    totalRow.getCell(column).value = {
      formula: `SUM(${letter}7:${letter}${totalRow.number - 1})`,
    };
  }
  const last = totalRow.number;
  styleTableRows(details, 7, last, headers.length, last);
  enableTableFilter(details, 6, last - 1, headers.length);
  for (let row = 7; row < last; row += 1) {
    details.getCell(row, 2).numFmt = reportFormats.date;
    for (const column of [5, 6, 7, 8, 9])
      details.getCell(row, column).numFmt = reportFormats.money(currency);
    details.getCell(row, 10).numFmt = reportFormats.percent;
  }
  for (const column of [5, 6, 7, 9])
    totalRow.getCell(column).numFmt = reportFormats.money(currency);
  await addCompanyLogo(workbook, company);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
