import { documentTotals, formatMoney, formatMonth } from "@/services/calc";
import { monthlyRevenue } from "@/services/financialReports";
import type { CompanySettings, DocumentRecord } from "@/types";

export async function buildFinancialReportPdf(
  records: DocumentRecord[],
  settings: CompanySettings,
  period: string,
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const finalized = records.filter(
    (record) => record.type === "tax_invoice" && record.status === "finalized",
  );
  const revenue = finalized.reduce((sum, invoice) => sum + documentTotals(invoice).subtotal, 0);
  const vat = finalized.reduce((sum, invoice) => sum + documentTotals(invoice).vat, 0);
  const total = finalized.reduce((sum, invoice) => sum + documentTotals(invoice).total, 0);
  const cost = finalized.reduce((sum, invoice) => sum + invoice.costBeforeVat, 0);
  const monthly = monthlyRevenue(finalized);

  pdf.setFillColor(32, 56, 100);
  pdf.rect(0, 0, 297, 36, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(settings.name, 14, 14);
  pdf.setFontSize(12);
  pdf.text("Financial Reports", 14, 23);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(
    `Period: ${period}   |   Generated: ${new Date().toLocaleString()}   |   Currency: ${settings.currency}`,
    14,
    31,
  );

  pdf.setTextColor(32, 56, 100);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  const metrics: Array<[string, string]> = [
    ["Finalized invoices", String(finalized.length)],
    ["Revenue before VAT", formatMoney(revenue, settings.currency)],
    ["VAT collected", formatMoney(vat, settings.currency)],
    ["Grand total", formatMoney(total, settings.currency)],
    ["Cost before VAT", formatMoney(cost, settings.currency)],
    ["Gross profit", formatMoney(revenue - cost, settings.currency)],
  ];
  metrics.forEach(([label, value], index) => {
    const x = 14 + (index % 3) * 92;
    const y = 50 + Math.floor(index / 3) * 18;
    pdf.setDrawColor(225, 230, 238);
    pdf.roundedRect(x, y - 7, 86, 14, 2, 2, "S");
    pdf.text(label, x + 3, y - 1);
    pdf.setFont("helvetica", "normal");
    pdf.text(value, x + 3, y + 4);
    pdf.setFont("helvetica", "bold");
  });

  pdf.setFillColor(244, 163, 64);
  pdf.rect(14, 91, 269, 8, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(9);
  pdf.text("Monthly revenue", 17, 96.5);
  pdf.setTextColor(32, 56, 100);
  let y = 107;
  pdf.setFont("helvetica", "bold");
  pdf.text("Month", 17, y);
  pdf.text("Invoices", 120, y, { align: "right" });
  pdf.text("Revenue before VAT", 180, y, { align: "right" });
  pdf.text("VAT", 230, y, { align: "right" });
  pdf.text("Grand total", 280, y, { align: "right" });
  y += 7;
  pdf.setFont("helvetica", "normal");
  monthly.forEach((row) => {
    if (y > 190) {
      pdf.addPage();
      y = 20;
    }
    pdf.setDrawColor(230, 234, 239);
    pdf.line(14, y + 2, 283, y + 2);
    pdf.text(formatMonth(row.month), 17, y);
    pdf.text(String(row.invoiceCount), 120, y, { align: "right" });
    pdf.text(formatMoney(row.revenue, settings.currency), 180, y, { align: "right" });
    pdf.text(formatMoney(row.vat, settings.currency), 230, y, { align: "right" });
    pdf.text(formatMoney(row.grandTotal, settings.currency), 280, y, { align: "right" });
    y += 8;
  });
  pdf.setFontSize(8);
  pdf.setTextColor(110, 120, 132);
  pdf.text(
    "Based on finalized tax invoices only. No draft or cancelled invoices are included.",
    14,
    202,
  );
  return pdf.output("blob");
}
