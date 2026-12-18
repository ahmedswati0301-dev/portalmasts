import type {
  GrnDeliveryStatus,
  GrnInvoiceRecord,
  GrnInvoiceSubmissionStatus,
  GrnPaymentStatus,
  GrnStatus,
} from "@/types";

const headers = [
  "S No",
  "PO Number",
  "PO Value (AED)",
  "Current Stage (Auto)",
  "Delivery Status",
  "GRN Status",
  "GRN Number",
  "Invoice Submission",
  "Invoice Number",
  "Invoice Date",
  "Payment Status",
  "Expected Payment Date",
];

export function currentGrnInvoiceStage(record: GrnInvoiceRecord) {
  if (record.deliveryStatus !== "Delivered") return "Awaiting Delivery";
  if (record.grnStatus !== "GRN Updated") return "Awaiting GRN";
  if (record.invoiceSubmission !== "Submitted") return "Awaiting Invoice";
  if (record.paymentStatus !== "Paid") return "Awaiting Payment";
  return "Completed";
}

export function expectedPaymentDateFromInvoiceDate(invoiceDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(invoiceDate);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const originalDate = new Date(Date.UTC(year, month - 1, day));
  if (
    originalDate.getUTCFullYear() !== year ||
    originalDate.getUTCMonth() !== month - 1 ||
    originalDate.getUTCDate() !== day
  ) {
    return "";
  }
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = month % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDate = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
  return [
    targetDate.getUTCFullYear(),
    String(targetDate.getUTCMonth() + 1).padStart(2, "0"),
    String(targetDate.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function enforceGrnInvoiceWorkflow(record: GrnInvoiceRecord): GrnInvoiceRecord {
  const expectedPaymentDate =
    record.expectedPaymentDate || expectedPaymentDateFromInvoiceDate(record.invoiceDate);
  if (record.grnStatus !== "GRN Updated") {
    return {
      ...record,
      invoiceSubmission: "Not Submitted",
      paymentStatus: "Not Started",
      expectedPaymentDate,
    };
  }
  if (record.invoiceSubmission !== "Submitted") {
    return {
      ...record,
      paymentStatus: "Not Started",
      expectedPaymentDate,
    };
  }
  return { ...record, expectedPaymentDate };
}

export async function buildGrnInvoiceWorkbook(records: GrnInvoiceRecord[]): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Document Studio";
  const sheet = workbook.addWorksheet("PO Status Tracker");
  sheet.columns = [
    { width: 8 },
    { width: 22 },
    { width: 19 },
    { width: 23 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
    { width: 20 },
    { width: 24 },
    { width: 18 },
    { width: 18 },
    { width: 24 },
  ];
  sheet.mergeCells(1, 1, 1, headers.length);
  sheet.getCell(1, 1).value =
    "PO Status Tracker | PO Confirmed > Delivery > GRN > Invoice > Payment";
  sheet.getCell(1, 1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 14 };
  sheet.getCell(1, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF203A66" } };
  sheet.getRow(1).height = 28;
  const headerRow = sheet.getRow(3);
  headerRow.values = headers;
  headerRow.height = 36;
  headerRow.eachCell((cell, column) => {
    const color =
      column <= 4
        ? "FF24558A"
        : column <= 5
          ? "FF08775E"
          : column <= 7
            ? "FF94360F"
            : column <= 10
              ? "FF5141A5"
              : "FF0A713F";
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  sheet.views = [{ state: "frozen", ySplit: 3 }];
  sheet.autoFilter = {
    from: { row: 3, column: 1 },
    to: { row: 3 + records.length, column: headers.length },
  };

  records.forEach((record, index) => {
    const expectedPaymentDate =
      record.expectedPaymentDate || expectedPaymentDateFromInvoiceDate(record.invoiceDate);
    const row = sheet.addRow([
      index + 1,
      record.poNumber,
      record.poValue,
      currentGrnInvoiceStage(record),
      record.deliveryStatus,
      record.grnStatus,
      record.grnNumber,
      record.invoiceSubmission,
      record.invoiceNumber,
      record.invoiceDate ? new Date(`${record.invoiceDate}T00:00:00`) : "",
      record.paymentStatus,
      expectedPaymentDate ? new Date(`${expectedPaymentDate}T00:00:00`) : "",
    ]);
    row.getCell(3).numFmt = '"AED" #,##0.00';
    for (const column of [10, 12]) row.getCell(column).numFmt = "dd-mmm-yyyy";
    row.eachCell((cell) => {
      cell.alignment = { vertical: "middle" };
      cell.border = { bottom: { style: "hair", color: { argb: "FFD9E2EF" } } };
    });
  });
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function cellValue(value: unknown): unknown {
  if (value && typeof value === "object") {
    if ("result" in value) return value.result;
    if ("text" in value) return value.text;
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => ("text" in part ? part.text : "")).join("");
    }
  }
  return value;
}

function text(value: unknown) {
  const normalized = cellValue(value);
  return typeof normalized === "string" || typeof normalized === "number"
    ? String(normalized).trim()
    : "";
}

function parseDate(value: unknown, rowNumber: number, label: string) {
  const normalized = cellValue(value);
  if (normalized instanceof Date && !Number.isNaN(normalized.getTime())) {
    return [
      normalized.getFullYear(),
      String(normalized.getMonth() + 1).padStart(2, "0"),
      String(normalized.getDate()).padStart(2, "0"),
    ].join("-");
  }
  if (typeof normalized === "number" && Number.isFinite(normalized)) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(normalized) * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }
  const valueText = text(normalized);
  if (!valueText) return "";
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(valueText);
  if (iso) return `${iso[1]}-${iso[2]!.padStart(2, "0")}-${iso[3]!.padStart(2, "0")}`;
  const parsed = new Date(valueText);
  if (!Number.isNaN(parsed.getTime())) {
    return [
      parsed.getFullYear(),
      String(parsed.getMonth() + 1).padStart(2, "0"),
      String(parsed.getDate()).padStart(2, "0"),
    ].join("-");
  }
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(valueText);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, "0")}-${dmy[1]!.padStart(2, "0")}`;
  throw new Error(`Row ${rowNumber}: ${label} is not a valid date.`);
}

function parseStatus<T extends string>(
  value: unknown,
  accepted: readonly T[],
  rowNumber: number,
  label: string,
): T {
  const normalized = text(value)
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  if (!normalized) return accepted[0]!;
  if (normalized === "pending" || normalized === "notstarted") {
    const pending = accepted.find((status) =>
      ["pending", "notsubmitted", "waitingforgrn"].includes(
        status.toLowerCase().replace(/[^a-z]/g, ""),
      ),
    );
    if (pending) return pending;
    return accepted.find((status) => status === "Pending") ?? accepted[0]!;
  }
  const status = accepted.find(
    (candidate) => candidate.toLowerCase().replace(/[^a-z]/g, "") === normalized,
  );
  if (!status) throw new Error(`Row ${rowNumber}: unknown ${label} "${text(value)}".`);
  return status;
}

const aliases: Record<string, string[]> = {
  poNumber: ["ponumber", "pono", "purchaseordernumber", "purchaseorder"],
  poValue: ["povalueaed", "povaluepkr", "povalue", "purchaseordervalue", "amount"],
  deliveryStatus: ["deliverystatus", "delivery"],
  grnStatus: ["grnstatus"],
  grnNumber: ["grnnumber", "grnno"],
  invoiceSubmission: ["invoicesubmission", "invoicesubmissionstatus"],
  invoiceNumber: ["invoicenumber", "invoiceno", "invoicenum"],
  invoiceDate: ["invoicedate"],
  paymentStatus: ["paymentstatus", "payment"],
  expectedPaymentDate: ["expectedpaymentdate", "expectedpaymentdue", "paymentduedate"],
};

function findHeaderColumn(row: Array<unknown>, names: string[]) {
  return row.findIndex((value, index) => index > 0 && names.includes(normalizeHeader(value)));
}

export async function parseGrnInvoiceWorkbook(buffer: ArrayBuffer): Promise<GrnInvoiceRecord[]> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("The Excel workbook does not contain a worksheet.");

  let headerRowNumber = 0;
  let columns: Record<string, number> = {};
  for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, 10); rowNumber += 1) {
    const rowValues = sheet.getRow(rowNumber).values as unknown[];
    const found = Object.fromEntries(
      Object.entries(aliases).map(([field, names]) => [field, findHeaderColumn(rowValues, names)]),
    );
    if (found["poNumber"] !== -1 && found["poValue"] !== -1) {
      headerRowNumber = rowNumber;
      columns = found;
      break;
    }
  }
  if (!headerRowNumber) {
    throw new Error('Could not find "PO Number" and "PO Value" columns in the first 10 rows.');
  }

  const records: GrnInvoiceRecord[] = [];
  for (let rowNumber = headerRowNumber + 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const poNumber = text(row.getCell(columns["poNumber"]!).value);
    if (!poNumber) continue;
    const rawValue = cellValue(row.getCell(columns["poValue"]!).value);
    const rawAmount = text(rawValue);
    const poValue =
      typeof rawValue === "number" ? rawValue : Number(rawAmount.replace(/[^0-9.-]/g, ""));
    if (!rawAmount || !Number.isFinite(poValue) || poValue < 0) {
      throw new Error(`Row ${rowNumber}: PO Value must be a non-negative number.`);
    }
    const getValue = (field: string) =>
      columns[field] === -1 || columns[field] === undefined
        ? undefined
        : row.getCell(columns[field]!).value;
    const now = new Date().toISOString();
    const invoiceDate = parseDate(getValue("invoiceDate"), rowNumber, "Invoice Date");
    const expectedPaymentDate = parseDate(
      getValue("expectedPaymentDate"),
      rowNumber,
      "Expected Payment Date",
    );
    records.push({
      id: crypto.randomUUID(),
      poNumber,
      poValue,
      deliveryStatus: parseStatus<GrnDeliveryStatus>(
        getValue("deliveryStatus"),
        ["Pending", "Delivered"],
        rowNumber,
        "Delivery Status",
      ),
      grnStatus: parseStatus<GrnStatus>(
        getValue("grnStatus"),
        ["Waiting for GRN", "GRN Updated"],
        rowNumber,
        "GRN Status",
      ),
      grnNumber: text(getValue("grnNumber")),
      invoiceSubmission: parseStatus<GrnInvoiceSubmissionStatus>(
        getValue("invoiceSubmission"),
        ["Not Submitted", "Submitted"],
        rowNumber,
        "Invoice Submission",
      ),
      invoiceNumber: text(getValue("invoiceNumber")),
      invoiceDate,
      paymentStatus: parseStatus<GrnPaymentStatus>(
        getValue("paymentStatus"),
        ["Not Started", "Submitted", "Invoiced", "Approved", "Paid"],
        rowNumber,
        "Payment Status",
      ),
      expectedPaymentDate: expectedPaymentDate || expectedPaymentDateFromInvoiceDate(invoiceDate),
      createdAt: now,
      updatedAt: now,
    });
  }
  return records;
}
