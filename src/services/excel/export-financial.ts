import type { DocumentRecord, CompanySettings } from "@/types";
import {
  costVsRevenue,
  customerSales,
  finalizedInvoices,
  itemProfitability,
  monthlyRevenue,
  vatSummary,
} from "@/services/financialReports";
import { documentTotals, formatMonth, round2 } from "@/services/calc";
import {
  enableTableFilter,
  reportFormats,
  styleExecutiveSummary,
  styleReportSheet,
  styleTableHeader,
  styleTableRows,
} from "./styles";

const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const sheets = [
  "Executive Summary",
  "Monthly Revenue",
  "VAT Summary",
  "Customer Sales",
  "Item Profitability",
  "Cost vs Revenue",
  "Invoice Details",
] as const;
export type FinancialSheetName = (typeof sheets)[number];

function finishSheet(
  sheet: import("exceljs").Worksheet,
  headers: string[],
  rows: Array<Array<string | number | Date | null>>,
  widths: number[],
  title: string,
  period: string,
  settings: CompanySettings,
  totalColumns?: number[],
) {
  const columnCount = Math.max(headers.length, 2);
  sheet.columns = Array.from({ length: columnCount }, (_, index) => ({
    width: widths[index] ?? 16,
  }));
  styleReportSheet(sheet, title, period, settings.currency, columnCount, settings.name);
  const headerRow = 6;
  sheet.addRow(headers);
  styleTableHeader(sheet, headerRow, headers.length);
  for (const values of rows) sheet.addRow(values);
  const lastDataRow = Math.max(sheet.rowCount, headerRow);
  if (totalColumns?.length && rows.length) {
    const total = sheet.addRow(headers.map((_, index) => (index === 0 ? "TOTAL" : null)));
    const totalRowNumber = total.number;
    for (const column of totalColumns) {
      total.getCell(column).value = {
        formula: `SUM(${sheet.getColumn(column).letter}${headerRow + 1}:${sheet.getColumn(column).letter}${lastDataRow})`,
      };
    }
    styleTableRows(sheet, headerRow + 1, totalRowNumber, headers.length, totalRowNumber);
  } else {
    styleTableRows(sheet, headerRow + 1, lastDataRow, headers.length);
  }
  for (let column = 1; column <= headers.length; column += 1) {
    const columnKey = headers[column - 1]?.toLocaleLowerCase() ?? "";
    let numFmt: string | null = null;
    if (columnKey.includes("date")) numFmt = reportFormats.date;
    else if (
      columnKey.includes("%") ||
      columnKey.includes("margin") ||
      columnKey.includes("rate")
    ) {
      numFmt = reportFormats.percent;
    } else if (
      ["sales", "revenue", "vat", "total", "cost", "profit", "amount", "value"].some((word) =>
        columnKey.includes(word),
      )
    ) {
      numFmt = reportFormats.money(settings.currency);
    }
    if (numFmt) {
      for (let row = headerRow + 1; row <= sheet.rowCount; row += 1)
        sheet.getCell(row, column).numFmt = numFmt;
    }
  }
  sheet.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: lastDataRow, column: headers.length },
  };
  enableTableFilter(sheet, headerRow, lastDataRow, headers.length);
  return sheet;
}

export async function addCompanyLogo(
  workbook: import("exceljs").Workbook,
  settings: Pick<CompanySettings, "logo">,
) {
  if (!settings.logo) return;
  const response = await fetch(settings.logo);
  if (!response.ok) throw new Error("The company logo could not be loaded for the Excel report.");
  const contentType = response.headers.get("content-type") ?? "";
  const extension = contentType.includes("png")
    ? "png"
    : contentType.includes("jpeg")
      ? "jpeg"
      : null;
  if (!extension) return;
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)),
    );
  }
  const mimeType = extension === "png" ? "image/png" : "image/jpeg";
  const imageId = workbook.addImage({
    base64: `data:${mimeType};base64,${btoa(binary)}`,
    extension,
  });
  const sheet = workbook.getWorksheet("Executive Summary");
  sheet?.addImage(imageId, "G1:I4");
}

export async function buildFinancialWorkbook(
  records: DocumentRecord[],
  settings: CompanySettings,
  period: string,
  includedSheets: FinancialSheetName[] = [...sheets],
): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = settings.name;
  workbook.created = new Date();
  workbook.modified = new Date();
  const invoices = finalizedInvoices(records);
  const months = monthlyRevenue(invoices);
  const vatRows = vatSummary(invoices);
  const customers = customerSales(invoices);
  const items = itemProfitability(invoices);
  const costs = costVsRevenue(invoices);
  const subtotal = round2(
    invoices.reduce((sum, invoice) => sum + documentTotals(invoice).subtotal, 0),
  );
  const vat = round2(invoices.reduce((sum, invoice) => sum + documentTotals(invoice).vat, 0));
  const total = round2(invoices.reduce((sum, invoice) => sum + documentTotals(invoice).total, 0));
  const cost = round2(invoices.reduce((sum, invoice) => sum + invoice.costBeforeVat, 0));
  const profit = round2(subtotal - cost);
  const margin = subtotal ? profit / subtotal : 0;
  const create = (name: FinancialSheetName) => workbook.addWorksheet(name);

  if (includedSheets.includes("Executive Summary")) {
    const summary = finishSheet(
      create("Executive Summary"),
      ["Financial KPI", "Value"],
      [
        ["Finalized invoices", invoices.length],
        ["Revenue before VAT", subtotal],
        ["VAT collected", vat],
        ["Grand total", total],
        ["Cost before VAT", cost],
        ["Gross profit", profit],
        ["Profit margin", margin],
        ["Customers", customers.length],
      ],
      [34, 24],
      "Executive Financial Summary",
      period,
      settings,
    );
    styleExecutiveSummary(summary, 7, 14);
    for (const rowNumber of [8, 9, 10, 11, 12])
      summary.getCell(rowNumber, 2).numFmt = reportFormats.money(settings.currency);
    summary.getCell(13, 2).numFmt = reportFormats.percent;
  }

  if (includedSheets.includes("Monthly Revenue")) {
    finishSheet(
      create("Monthly Revenue"),
      [
        "Month",
        "Finalized invoices",
        "Revenue before VAT",
        "VAT amount",
        "Grand total",
        "MoM change %",
      ],
      months.map((row) => [
        formatMonth(row.month),
        row.invoiceCount,
        row.revenue,
        row.vat,
        row.grandTotal,
        row.changePercent === null ? "" : row.changePercent / 100,
      ]),
      [24, 18, 24, 20, 20, 18],
      "Monthly Revenue Report",
      period,
      settings,
      [2, 3, 4, 5],
    ).getColumn(6).numFmt = reportFormats.percent;
  }

  if (includedSheets.includes("VAT Summary")) {
    finishSheet(
      create("VAT Summary"),
      [
        "Invoice number",
        "Invoice date",
        "Customer",
        "Taxable sales",
        "VAT rate",
        "VAT collected",
        "Grand total",
      ],
      vatRows.map((row) => [
        row.number,
        new Date(`${row.date}T00:00:00`),
        row.customer,
        row.taxableSales,
        row.vatRate / 100,
        row.vat,
        row.total,
      ]),
      [22, 18, 32, 20, 14, 20, 20],
      "VAT Summary",
      period,
      settings,
      [4, 6, 7],
    ).getColumn(5).numFmt = reportFormats.percent;
  }

  if (includedSheets.includes("Customer Sales")) {
    finishSheet(
      create("Customer Sales"),
      ["Rank", "Customer", "Invoice count", "Sales before VAT", "VAT amount", "Total revenue"],
      customers.map((row, index) => [
        index + 1,
        row.customer,
        row.invoiceCount,
        row.sales,
        row.vat,
        row.revenue,
      ]),
      [12, 36, 16, 22, 20, 22],
      "Customer-wise Sales Report",
      period,
      settings,
      [3, 4, 5, 6],
    );
  }

  if (includedSheets.includes("Item Profitability")) {
    const itemCostsComplete = items.every((item) => item.cost !== null);
    const totalColumns = itemCostsComplete ? [3, 4, 5, 6] : [3, 4];
    finishSheet(
      create("Item Profitability"),
      [
        "Item code",
        "Item description",
        "Quantity sold",
        "Selling value",
        "Total cost",
        "Total profit",
        "Profit margin",
        "Cost completeness",
      ],
      items.map((row) => [
        row.code,
        row.description,
        row.quantity,
        row.sellingValue,
        row.cost,
        row.profit,
        row.margin === null ? "" : row.margin / 100,
        row.cost === null ? "Incomplete — cost not recorded" : "Complete",
      ]),
      [18, 42, 16, 22, 22, 22, 18, 32],
      "Item-wise Profitability",
      period,
      settings,
      totalColumns,
    ).getColumn(7).numFmt = reportFormats.percent;
  }

  if (includedSheets.includes("Cost vs Revenue")) {
    finishSheet(
      create("Cost vs Revenue"),
      ["Month", "Revenue before VAT", "Cost before VAT", "Gross profit", "Profit margin"],
      costs.map((row) => [
        formatMonth(row.month),
        row.revenue,
        row.cost,
        row.profit,
        row.margin / 100,
      ]),
      [24, 24, 24, 24, 18],
      "Cost vs Revenue",
      period,
      settings,
      [2, 3, 4],
    ).getColumn(5).numFmt = reportFormats.percent;
  }

  if (includedSheets.includes("Invoice Details")) {
    finishSheet(
      create("Invoice Details"),
      [
        "Invoice number",
        "Date",
        "Customer",
        "PO / reference",
        "Revenue before VAT",
        "VAT",
        "Grand total",
        "Cost before VAT",
        "Profit",
      ],
      invoices
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((invoice) => {
          const totals = documentTotals(invoice);
          return [
            invoice.number,
            new Date(`${invoice.date}T00:00:00`),
            invoice.customer.name,
            invoice.poNumber || invoice.reference,
            totals.subtotal,
            totals.vat,
            totals.total,
            invoice.costBeforeVat,
            round2(totals.subtotal - invoice.costBeforeVat),
          ];
        }),
      [22, 18, 32, 24, 22, 18, 22, 22, 18],
      "Finalized Invoice Details",
      period,
      settings,
      [5, 6, 7, 8, 9],
    );
  }

  await addCompanyLogo(workbook, settings);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: MIME });
}

export async function buildInvoiceWorkbook(
  invoices: DocumentRecord[],
  settings: CompanySettings,
  period: string,
): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = settings.name;
  const finalized = finalizedInvoices(invoices);
  const subtotal = round2(
    finalized.reduce((sum, invoice) => sum + documentTotals(invoice).subtotal, 0),
  );
  const vatTotal = round2(finalized.reduce((sum, invoice) => sum + documentTotals(invoice).vat, 0));
  const grandTotal = round2(
    finalized.reduce((sum, invoice) => sum + documentTotals(invoice).total, 0),
  );
  const summary = finishSheet(
    workbook.addWorksheet("Executive Summary"),
    ["Financial KPI", "Value"],
    [
      ["Finalized invoices", finalized.length],
      ["Revenue before VAT", subtotal],
      ["VAT collected", vatTotal],
      ["Grand total", grandTotal],
    ],
    [34, 24],
    "Tax Invoice Export Summary",
    period,
    settings,
  );
  styleExecutiveSummary(summary, 7, 10);
  for (const rowNumber of [8, 9, 10])
    summary.getCell(rowNumber, 2).numFmt = reportFormats.money(settings.currency);
  const sheet = workbook.addWorksheet("Tax Invoices");
  const headers = [
    "Invoice number",
    "Date",
    "Customer",
    "PO / reference",
    "Subtotal",
    "VAT",
    "Grand total",
    "Status",
  ];
  sheet.columns = [22, 18, 36, 24, 20, 18, 20, 16].map((width) => ({ width }));
  styleReportSheet(
    sheet,
    "Tax Invoice Register",
    period,
    settings.currency,
    headers.length,
    settings.name,
  );
  sheet.addRow(headers);
  styleTableHeader(sheet, 6, headers.length);
  for (const invoice of finalized
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number))) {
    const totals = documentTotals(invoice);
    sheet.addRow([
      invoice.number,
      new Date(`${invoice.date}T00:00:00`),
      invoice.customer.name,
      invoice.poNumber || invoice.reference,
      totals.subtotal,
      totals.vat,
      totals.total,
      "Finalized",
    ]);
  }
  const lastDataRow = Math.max(sheet.rowCount, 6);
  const lastFilterRow = lastDataRow;
  if (finalized.length) {
    const totalRow = sheet.addRow(["TOTAL", null, null, null, null, null, null, null]);
    for (const column of [5, 6, 7]) {
      const letter = sheet.getColumn(column).letter;
      totalRow.getCell(column).value = {
        formula: `SUM(${letter}7:${letter}${lastDataRow})`,
      };
    }
    styleTableRows(sheet, 7, totalRow.number, headers.length, totalRow.number);
    for (const column of [5, 6, 7])
      totalRow.getCell(column).numFmt = reportFormats.money(settings.currency);
  } else {
    styleTableRows(sheet, 7, lastDataRow, headers.length);
  }
  enableTableFilter(sheet, 6, lastFilterRow, headers.length);
  for (let row = 7; row <= lastDataRow; row += 1) {
    sheet.getCell(row, 2).numFmt = reportFormats.date;
    for (const column of [5, 6, 7])
      sheet.getCell(row, column).numFmt = reportFormats.money(settings.currency);
  }
  await addCompanyLogo(workbook, settings);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: MIME });
}

export async function buildDocumentRegisterWorkbook(
  documents: DocumentRecord[],
  settings: CompanySettings,
  period: string,
): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = settings.name;
  const subtotal = round2(
    documents
      .filter((document) => document.type !== "delivery_note")
      .reduce((sum, document) => sum + documentTotals(document).subtotal, 0),
  );
  const vatTotal = round2(
    documents
      .filter((document) => document.type !== "delivery_note")
      .reduce((sum, document) => sum + documentTotals(document).vat, 0),
  );
  const summary = finishSheet(
    workbook.addWorksheet("Executive Summary"),
    ["Export KPI", "Value"],
    [
      ["Selected documents", documents.length],
      ["Quotations", documents.filter((document) => document.type === "quotation").length],
      ["Delivery notes", documents.filter((document) => document.type === "delivery_note").length],
      ["Tax invoices", documents.filter((document) => document.type === "tax_invoice").length],
      ["Priced subtotal", subtotal],
      ["VAT amount", vatTotal],
    ],
    [34, 24],
    "Selected Document Export Summary",
    period,
    settings,
  );
  styleExecutiveSummary(summary, 7, 12);
  summary.getCell(11, 2).numFmt = reportFormats.money(settings.currency);
  summary.getCell(12, 2).numFmt = reportFormats.money(settings.currency);
  const sheet = workbook.addWorksheet("Selected Documents");
  const headers = [
    "Type",
    "Document number",
    "Date",
    "Customer",
    "PO / reference",
    "Subtotal / qty",
    "VAT",
    "Grand total",
  ];
  sheet.columns = [18, 24, 18, 36, 24, 20, 18, 20].map((width) => ({ width }));
  styleReportSheet(
    sheet,
    "Selected Document Register",
    period,
    settings.currency,
    headers.length,
    settings.name,
  );
  sheet.addRow(headers);
  styleTableHeader(sheet, 6, headers.length);
  for (const document of documents
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number))) {
    const totals = documentTotals(document);
    sheet.addRow([
      document.type.replace("_", " "),
      document.number,
      new Date(`${document.date}T00:00:00`),
      document.customer.name,
      document.poNumber || document.reference,
      document.type === "delivery_note" ? totals.totalQty : totals.subtotal,
      document.type === "delivery_note" ? null : totals.vat,
      document.type === "delivery_note" ? null : totals.total,
    ]);
  }
  const lastRow = Math.max(sheet.rowCount, 6);
  styleTableRows(sheet, 7, lastRow, headers.length);
  enableTableFilter(sheet, 6, lastRow, headers.length);
  for (let row = 7; row <= lastRow; row += 1) {
    sheet.getCell(row, 3).numFmt = reportFormats.date;
    for (const column of [7, 8])
      sheet.getCell(row, column).numFmt = reportFormats.money(settings.currency);
  }
  await addCompanyLogo(workbook, settings);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: MIME });
}
