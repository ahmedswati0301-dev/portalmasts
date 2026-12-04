import type { jsPDF } from "jspdf";
import type { CompanySettings, ProfileSettings } from "@/types";

const MARGIN = 18;
const CONTENT_TOP = 75;
const CONTENT_BOTTOM = 278;
const LINE_HEIGHT = 4.8;

type PdfImage = { data: string; width: number; height: number };

async function loadPdfImage(source: string): Promise<PdfImage> {
  const response = await fetch(source);
  if (!response.ok) throw new Error("An image could not be loaded for the CV.");
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("A CV image could not be prepared.");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { data: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
}

function addFittedImage(
  pdf: jsPDF,
  image: PdfImage,
  x: number,
  y: number,
  maxWidth: number,
  maxHeight: number,
) {
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  pdf.addImage(
    image.data,
    "PNG",
    x + (maxWidth - width) / 2,
    y + (maxHeight - height) / 2,
    width,
    height,
  );
}

export async function buildProfilePortfolioPdf(
  profile: ProfileSettings,
  email: string,
  company: CompanySettings,
): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: false });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - MARGIN * 2;
  const name = profile.fullName.trim() || "Professional CV";
  const companyLogo = company.logo ? await loadPdfImage(company.logo) : null;
  const profilePhoto = profile.photo ? await loadPdfImage(profile.photo) : null;
  const initials =
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "CV";

  pdf.setProperties({
    title: `${name} - CV`,
    subject: `Curriculum vitae for ${name}`,
    author: name,
  });

  const drawPageChrome = () => {
    pdf.setFillColor(20, 45, 112);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
    pdf.setDrawColor(255, 183, 35);
    pdf.setLineWidth(1);
    pdf.rect(5, 5, pageWidth - 10, pageHeight - 10);

    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(12, 67, pageWidth - 24, pageHeight - 80, 2, 2, "F");
    pdf.setFillColor(255, 183, 35);
    pdf.rect(12, 62, pageWidth - 24, 1.4, "F");

    if (companyLogo) {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(14, 12, 44, 37, 2, 2, "F");
      addFittedImage(pdf, companyLogo, 17, 15, 38, 31);
    }

    const photoX = pageWidth - MARGIN - 31;
    pdf.setDrawColor(255, 183, 35);
    pdf.setLineWidth(0.7);
    pdf.roundedRect(photoX, 13, 31, 36, 2, 2, "S");
    if (profilePhoto) {
      addFittedImage(pdf, profilePhoto, photoX + 1.5, 14.5, 28, 33);
    } else {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(photoX + 1.5, 14.5, 28, 33, 1.5, 1.5, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(16);
      pdf.setTextColor(20, 45, 112);
      pdf.text(initials, photoX + 15.5, 33, { align: "center" });
    }

    const titleX = companyLogo ? 64 : MARGIN;
    const titleWidth = pageWidth - titleX - MARGIN - 37;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(255, 207, 100);
    const companyLines = pdf.splitTextToSize(company.name, titleWidth) as string[];
    pdf.text(companyLines.slice(0, 2), titleX, 17);

    const nameY = companyLines.length > 1 ? 31 : 28;
    pdf.setFontSize(18);
    pdf.setTextColor(255, 255, 255);
    const nameLines = pdf.splitTextToSize(name, titleWidth) as string[];
    pdf.text(nameLines.slice(0, 2), titleX, nameY);

    const nameEndY = nameY + Math.min(nameLines.length, 2) * 7;
    if (profile.designation) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(224, 232, 247);
      const roleLines = pdf.splitTextToSize(profile.designation, titleWidth) as string[];
      pdf.text(roleLines.slice(0, 1), titleX, nameEndY);
    }

    const contactDetails = [email.trim(), profile.phone.trim()].filter(Boolean).join(" | ");
    if (contactDetails) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(224, 232, 247);
      const contactLines = pdf.splitTextToSize(contactDetails, titleWidth) as string[];
      pdf.text(contactLines.slice(0, 2), titleX, 56);
    }
  };

  let y = CONTENT_TOP;
  const ensureSpace = (height: number) => {
    if (y + height > CONTENT_BOTTOM) {
      pdf.addPage();
      drawPageChrome();
      y = CONTENT_TOP;
    }
  };

  drawPageChrome();

  const section = (title: string, content: string) => {
    if (!content.trim()) return;

    ensureSpace(18);
    pdf.setFillColor(255, 183, 35);
    pdf.rect(MARGIN, y - 3, 1.4, 5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(20, 45, 112);
    pdf.text(title.toUpperCase(), MARGIN + 4, y);
    y += 3;
    pdf.setDrawColor(226, 231, 240);
    pdf.setLineWidth(0.25);
    pdf.line(MARGIN, y, pageWidth - MARGIN, y);
    y += 5;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(40, 48, 60);
    for (const paragraph of content.split(/\r?\n/)) {
      if (!paragraph.trim()) {
        y += 2;
        continue;
      }
      const lines = pdf.splitTextToSize(paragraph, contentWidth) as string[];
      for (const line of lines) {
        ensureSpace(LINE_HEIGHT);
        pdf.text(line, MARGIN, y);
        y += LINE_HEIGHT;
      }
      y += 1.5;
    }
    y += 3;
  };

  section("Professional Summary", profile.bio);
  section("Skills", profile.skills);
  section("Professional Experience", profile.experience);
  section("Education", profile.education);
  section("Certifications", profile.certifications);

  const companyDetails = [
    { label: "Company", value: company.name },
    { label: "Address", value: company.address },
    { label: "Phone", value: company.phone },
    { label: "Email", value: company.email },
    { label: "Website", value: company.website },
    { label: "Tax Registration Number", value: company.trn },
    { label: "Supplier Number", value: company.supplierNo },
  ]
    .filter(({ value }) => value.trim())
    .map(({ label, value }) => `${label}: ${value}`)
    .join("\n");
  section("Company Information", companyDetails);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(255, 255, 255);
    pdf.text(`Page ${page} of ${pageCount}`, pageWidth - MARGIN, 289, { align: "right" });
  }

  return pdf.output("blob");
}
