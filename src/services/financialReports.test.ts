import { describe, expect, it } from "vitest";
import type { CompanySettings, DocumentRecord } from "@/types";
import { buildFinancialWorkbook, buildInvoiceWorkbook } from "./excel/export-financial";
import {
  costVsRevenue,
  customerSales,
  finalizedInvoices,
  itemProfitability,
  monthlyRevenue,
  vatSummary,
} from "./financialReports";

function invoice(
  id: string,
  date: string,
  overrides: Partial<DocumentRecord> = {},
): DocumentRecord {
  return {
    id,
    type: "tax_invoice",
    number: `INV-${id}`,
    date,
    dueDate: "",
    poNumber: "",
    reference: "",
    paymentTerms: "",
    validity: "",
    customer: { name: "Customer A", address: "", attention: "", trn: "", phone: "", email: "" },
    deliveryLocation: "",
    items: [
      {
        id: `item-${id}`,
        code: "ITEM-1",
        description: "Test item",
        qty: 2,
        uom: "Nos",
        unitPrice: 100,
        unitCost: 60,
      },
    ],
    vatPercent: 5,
    currency: "AED",
    notes: "",
    costBeforeVat: 120,
    status: "finalized",
    createdAt: `${date}T00:00:00.000Z`,
    updatedAt: `${date}T00:00:00.000Z`,
    ...overrides,
  };
}

const companySettings: CompanySettings = {
  name: "Example Company",
  nameArabic: "",
  logo: "",
  address: "",
  phone: "",
  email: "",
  trn: "",
  supplierNo: "",
  website: "",
  signatoryName: "",
  signature: "",
  stamp: "",
  bank: {
    bankName: "",
    accountType: "",
    accountName: "",
    currencySwift: "",
    accountNumber: "",
    iban: "",
  },
  vatPercent: 5,
  currency: "AED",
  prefixes: {
    quotation: "QT-",
    delivery_note: "DN-",
    tax_invoice: "INV-",
  },
};

function blobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error("Excel export did not produce an ArrayBuffer."));
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("Could not read the generated workbook."));
    reader.readAsArrayBuffer(blob);
  });
}

describe("financial report calculations", () => {
  it("uses only finalized tax invoices and compares monthly sales to the previous month", () => {
    const records = [
      invoice("jan", "2026-01-15"),
      invoice("feb", "2026-02-15"),
      invoice("draft", "2026-02-20", { status: "draft" }),
      invoice("cancelled", "2026-02-21", { status: "cancelled" }),
      { ...invoice("quote", "2026-02-22"), type: "quotation" as const },
    ];

    expect(finalizedInvoices(records).map((record) => record.id)).toEqual(["jan", "feb"]);
    expect(monthlyRevenue(records)).toEqual([
      {
        month: "2026-01",
        invoiceCount: 1,
        revenue: 200,
        vat: 10,
        grandTotal: 210,
        previousRevenue: 0,
        changePercent: null,
      },
      {
        month: "2026-02",
        invoiceCount: 1,
        revenue: 200,
        vat: 10,
        grandTotal: 210,
        previousRevenue: 200,
        changePercent: 0,
      },
    ]);
  });

  it("ranks customers and reports VAT using actual invoice values", () => {
    const records = [
      invoice("a", "2026-03-01"),
      invoice("b", "2026-03-02", {
        customer: { name: "Customer B", address: "", attention: "", trn: "", phone: "", email: "" },
      }),
      invoice("c", "2026-03-03", {
        customer: { name: "Customer A", address: "", attention: "", trn: "", phone: "", email: "" },
      }),
    ];

    expect(
      customerSales(records).map((row) => [
        row.customer,
        row.invoiceCount,
        row.sales,
        row.vat,
        row.revenue,
      ]),
    ).toEqual([
      ["Customer A", 2, 400, 20, 420],
      ["Customer B", 1, 200, 10, 210],
    ]);
    expect(vatSummary(records)[0]).toMatchObject({
      number: "INV-a",
      taxableSales: 200,
      vatRate: 5,
      vat: 10,
      total: 210,
    });
  });

  it("does not estimate item costs when any matching sold line has no recorded cost", () => {
    const records = [
      invoice("known", "2026-04-01"),
      invoice("unknown", "2026-04-02", {
        items: [
          {
            id: "missing",
            code: "ITEM-1",
            description: "Test item",
            qty: 1,
            uom: "Nos",
            unitPrice: 100,
          },
        ],
      }),
    ];

    expect(itemProfitability(records)).toEqual([
      {
        code: "ITEM-1",
        description: "Test item",
        quantity: 3,
        sellingValue: 300,
        cost: null,
        profit: null,
        margin: null,
      },
    ]);
  });

  it("uses invoice-recorded cost for monthly gross profit", () => {
    expect(costVsRevenue([invoice("april", "2026-04-01")])).toEqual([
      { month: "2026-04", revenue: 200, cost: 120, profit: 80, margin: 40 },
    ]);
  });

  it("builds the seven-sheet financial workbook from finalized invoices only", async () => {
    const blob = await buildFinancialWorkbook(
      [
        invoice("final", "2026-04-01"),
        invoice("draft", "2026-04-02", { status: "draft" }),
        invoice("cancelled", "2026-04-03", { status: "cancelled" }),
      ],
      companySettings,
      "April 2026",
    );
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await blobAsArrayBuffer(blob));

    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Executive Summary",
      "Monthly Revenue",
      "VAT Summary",
      "Customer Sales",
      "Item Profitability",
      "Cost vs Revenue",
      "Invoice Details",
    ]);
    const summary = workbook.getWorksheet("Executive Summary");
    expect(summary?.views[0]).toMatchObject({ showGridLines: false, zoomScale: 90 });
    expect(summary?.getCell("A6").fill).toMatchObject({
      fgColor: { argb: "FF203864" },
    });
    expect(summary?.getCell("A7").fill).toMatchObject({
      fgColor: { argb: "FFEEF3F9" },
    });
    expect(summary?.getCell("B8").numFmt).toBe('"AED" #,##0.00;[Red]("AED" #,##0.00);-');
    expect(workbook.getWorksheet("Invoice Details")?.getCell("A7").value).toBe("INV-final");
    expect(workbook.getWorksheet("Invoice Details")?.getCell("A8").value).toBe("TOTAL");
  }, 20000);

  it("keeps internal item costs out of the invoice register export", async () => {
    const blob = await buildInvoiceWorkbook(
      [invoice("public", "2026-04-01")],
      companySettings,
      "April 2026",
    );
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await blobAsArrayBuffer(blob));
    const sheet = workbook.getWorksheet("Tax Invoices");
    const headers = Array.from({ length: 8 }, (_, index) => sheet?.getCell(6, index + 1).value);

    expect(headers).not.toContain("Cost before VAT");
    expect(headers).not.toContain("Unit cost");
  });
});
