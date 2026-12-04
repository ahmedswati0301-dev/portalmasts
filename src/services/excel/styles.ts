import type { Worksheet } from "exceljs";

const NAVY = "203864";
const ORANGE = "F4A340";
const PALE_BLUE = "EEF3F9";
const PALE_ORANGE = "FFF4E5";
const GREY = "F5F7FA";
const BORDER = "D9E1EC";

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
    cell.font = {
      name: rowNumber === 2 ? "Aptos Display" : "Aptos",
      size,
      bold: rowNumber < 3,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${fill}` } };
    cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    sheet.getRow(rowNumber).height = rowNumber === 2 ? 30 : rowNumber === 1 ? 25 : 19;
  }
  sheet.mergeCells(`A5:${end}5`);
  sheet.getCell("A5").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${ORANGE}` },
  };
  sheet.getRow(5).height = 4;
  sheet.views = [{ state: "frozen", ySplit: 6, showGridLines: false, zoomScale: 90 }];
  sheet.properties.tabColor = {
    argb: `FF${title.toLocaleLowerCase().includes("summary") ? ORANGE : NAVY}`,
  };
  sheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalDpi: 300,
    verticalDpi: 300,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };
  sheet.pageSetup.printTitlesRow = "6:6";
  sheet.headerFooter.oddFooter = "&LDocument Studio&CPage &P of &N&RConfidential";
}

export function styleTableHeader(sheet: Worksheet, rowNumber: number, columns: number) {
  const row = sheet.getRow(rowNumber);
  row.height = 30;
  for (let column = 1; column <= columns; column += 1) {
    const cell = row.getCell(column);
    cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${NAVY}` } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      bottom: { style: "medium", color: { argb: `FF${ORANGE}` } },
      right: { style: "thin", color: { argb: "FF38527A" } },
    };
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
    row.height = rowNumber === totalRow ? 26 : 22;
    for (let column = 1; column <= columns; column += 1) {
      const cell = row.getCell(column);
      const value = cell.value;
      const isFormula = value !== null && typeof value === "object" && "formula" in value;
      const horizontal =
        typeof value === "number" || isFormula
          ? "right"
          : value instanceof Date
            ? "center"
            : "left";
      cell.font = { name: "Aptos", size: 10, color: { argb: "FF25334A" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: rowNumber % 2 === 0 ? `FF${GREY}` : "FFFFFFFF" },
      };
      cell.border = { bottom: { style: "thin", color: { argb: `FF${BORDER}` } } };
      cell.alignment = { vertical: "middle", horizontal, wrapText: true, indent: 1 };
      if (typeof cell.value === "number" && cell.value < 0) {
        cell.font = { ...cell.font, color: { argb: "FFC00000" } };
      }
    }
    if (rowNumber === totalRow) {
      row.height = 24;
      for (let column = 1; column <= columns; column += 1) {
        const cell = row.getCell(column);
        cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${NAVY}` } };
        cell.border = { top: { style: "medium", color: { argb: `FF${ORANGE}` } } };
      }
    }
  }
}

export function styleExecutiveSummary(sheet: Worksheet, firstRow: number, lastRow: number) {
  for (let rowNumber = firstRow; rowNumber <= lastRow; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    row.height = 28;
    const label = row.getCell(1);
    label.font = { name: "Aptos", size: 10, bold: true, color: { argb: `FF${NAVY}` } };
    label.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: `FF${PALE_BLUE}` },
    };
    label.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    label.border = { bottom: { style: "thin", color: { argb: `FF${BORDER}` } } };

    const value = row.getCell(2);
    value.font = { name: "Aptos Display", size: 12, bold: true, color: { argb: `FF${NAVY}` } };
    value.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: `FF${PALE_ORANGE}` },
    };
    value.alignment = { vertical: "middle", horizontal: "right", indent: 1 };
    value.border = {
      left: { style: "medium", color: { argb: `FF${ORANGE}` } },
      bottom: { style: "thin", color: { argb: `FF${BORDER}` } },
    };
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
  money: (currency = "AED") => {
    const code = currency.replace(/"/g, '""') || "AED";
    return `"${code}" #,##0.00;[Red]("${code}" #,##0.00);-`;
  },
  percent: "0.00%;[Red](0.00%);-",
  date: "dd mmm yyyy",
};
