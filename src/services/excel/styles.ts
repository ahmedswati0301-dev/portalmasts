import type { Worksheet } from "exceljs";

const NAVY = "203864";
const ORANGE = "F4A340";
const GREY = "F1F3F5";
const BORDER = "D7DEE8";

export function styleReportSheet(
  sheet: Worksheet,
  title: string,
  period: string,
  currency: string,
  columns: number,
  companyName: string,
) {
  const end = sheet.getColumn(columns).letter;
  for (const [rowNumber, value, size, fill] of [
    [1, companyName, 15, NAVY],
    [2, title, 18, NAVY],
    [3, `Reporting period: ${period}`, 10, NAVY],
    [4, `Generated: ${new Date().toLocaleString()}  ·  Currency: ${currency}`, 10, NAVY],
  ] as const) {
    sheet.mergeCells(`A${rowNumber}:${end}${rowNumber}`);
    const cell = sheet.getCell(`A${rowNumber}`);
    cell.value = value;
    cell.font = { name: "Aptos", size, bold: rowNumber < 3, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(rowNumber).height = rowNumber === 2 ? 30 : rowNumber === 1 ? 25 : 19;
  }
  sheet.getRow(5).height = 8;
  sheet.views = [{ state: "frozen", ySplit: 6 }];
  sheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalDpi: 300,
    verticalDpi: 300,
  };
  sheet.pageSetup.printTitlesRow = "6:6";
  sheet.headerFooter.oddFooter = "&LDocument Studio&CPage &P of &N&RConfidential";
}

export function styleTableHeader(sheet: Worksheet, rowNumber: number, columns: number) {
  const row = sheet.getRow(rowNumber);
  row.height = 26;
  for (let column = 1; column <= columns; column += 1) {
    const cell = row.getCell(column);
    cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ORANGE } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: `FF${NAVY}` } } };
  }
}

export function styleTableRows(
  sheet: Worksheet,
  firstRow: number,
  lastRow: number,
  columns: number,
  totalRow?: number,
) {
  for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    for (let column = 1; column <= columns; column += 1) {
      const cell = row.getCell(column);
      cell.font = { name: "Aptos", size: 10, color: { argb: "FF243247" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: rowNumber % 2 === 0 ? GREY : "FFFFFF" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: `FF${BORDER}` } } };
      cell.alignment = { vertical: "middle", wrapText: true };
      if (typeof cell.value === "number" && cell.value < 0) {
        cell.font = { ...cell.font, color: { argb: "FFC00000" } };
      }
    }
    if (rowNumber === totalRow) {
      row.height = 24;
      for (let column = 1; column <= columns; column += 1) {
        const cell = row.getCell(column);
        cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
        cell.border = { top: { style: "medium", color: { argb: `FF${ORANGE}` } } };
      }
    }
  }
}

export function enableTableFilter(
  sheet: Worksheet,
  headerRow: number,
  lastRow: number,
  columns: number,
) {
  if (lastRow < headerRow) return;
  sheet.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: lastRow, column: columns },
  };
}

export const reportFormats = {
  money: "#,##0.00;[Red](#,##0.00);-",
  percent: "0.00%;[Red](0.00%);-",
  date: "dd mmm yyyy",
};
