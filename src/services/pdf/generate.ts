/** A4 at 96 dpi. The document templates are laid out at exactly this width. */
export const PAGE_WIDTH = 794;
export const PAGE_HEIGHT = 1123;
const TOP_MARGIN = 34;

export interface PdfMeta {
  /** Printed bottom-left on every page, e.g. "TAX INVOICE | INV-001" */
  footerLabel: string;
}

export function fitDocumentToOnePage(page: HTMLElement) {
  const body = page.querySelector<HTMLElement>(".doc-body");
  if (!body) return;

  body.style.removeProperty("zoom");
  body.style.removeProperty("width");
  const footerHeight = page.querySelector<HTMLElement>(".doc-footer")?.offsetHeight ?? 49;
  const pageLineHeight = page.querySelector<HTMLElement>(".doc-pageline")?.offsetHeight ?? 20;
  const fitScale = Math.min(
    1,
    (PAGE_HEIGHT - footerHeight - pageLineHeight - 8) / body.scrollHeight,
  );
  page.style.setProperty("--doc-fit-scale", String(fitScale));
}

/**
 * Builds a PDF from a rendered document template (an element with class "doc").
 *
 * The body is photographed once and cut into A4 pages at the edges of the elements marked
 * `data-pdf-block`, so a table row or signature box is never split across pages. The footer
 * band is photographed separately and repeated on every page with the page number.
 */
export async function renderDocumentPdf(source: HTMLElement, meta: PdfMeta): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);

  // Work on an unscaled copy off-screen: the on-screen preview is shrunk to fit its panel.
  const host = document.createElement("div");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_WIDTH}px;background:#fff;`;
  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.minHeight = "0";
  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    await Promise.all(
      Array.from(clone.querySelectorAll("img")).map((img) => img.decode().catch(() => undefined)),
    );
    await document.fonts.ready;

    if (clone.classList.contains("doc--fit-one-page")) {
      fitDocumentToOnePage(clone);
      const canvas = await html2canvas(clone, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        logging: false,
      });
      const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
      pdf.addImage(
        canvas.toDataURL("image/jpeg", 0.93),
        "JPEG",
        0,
        0,
        pdf.internal.pageSize.getWidth(),
        pdf.internal.pageSize.getHeight(),
        undefined,
        "FAST",
      );
      return pdf.output("blob");
    }

    const body = clone.querySelector<HTMLElement>(".doc-body");
    const band = clone.querySelector<HTMLElement>(".doc-footer");
    if (!body) throw new Error("Document template not found.");

    const bodyTop = body.getBoundingClientRect().top;
    const blocks = Array.from(body.querySelectorAll<HTMLElement>("[data-pdf-block]")).map((el) => {
      const rect = el.getBoundingClientRect();
      return { top: rect.top - bodyTop, bottom: rect.bottom - bodyTop };
    });
    const contentHeight = Math.ceil(Math.max(0, ...blocks.map((b) => b.bottom)) + 4);
    const bandHeight = band ? band.getBoundingClientRect().height : 0;
    const reserved = bandHeight + 34; // footer band plus the page-number line above it

    // Decide where each page starts and ends, in CSS pixels of the body.
    const pages: Array<{ start: number; end: number }> = [];
    let start = 0;
    while (start < contentHeight) {
      const offset = pages.length === 0 ? 0 : TOP_MARGIN;
      const limit = start + PAGE_HEIGHT - reserved - offset;
      let end = contentHeight;
      if (limit < contentHeight) {
        const crossing = blocks.find((b) => b.top < limit && b.bottom > limit && b.top > start + 1);
        end = crossing ? crossing.top : limit;
      }
      pages.push({ start, end });
      start = end;
    }

    const scale = 2;
    const options = { scale, backgroundColor: "#ffffff", useCORS: true, logging: false } as const;
    const bodyCanvas = await html2canvas(body, options);
    const bandCanvas = band ? await html2canvas(band, options) : null;

    const pdf = new jsPDF({ unit: "pt", format: "a4", compress: true });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const pt = pageW / PAGE_WIDTH;

    pages.forEach((page, index) => {
      if (index > 0) pdf.addPage();
      const height = page.end - page.start;
      const slice = document.createElement("canvas");
      slice.width = bodyCanvas.width;
      slice.height = Math.max(1, Math.round(height * scale));
      const ctx = slice.getContext("2d");
      if (!ctx) throw new Error("Could not draw the page.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(bodyCanvas, 0, -Math.round(page.start * scale));
      const top = index === 0 ? 0 : TOP_MARGIN;
      pdf.addImage(slice.toDataURL("image/jpeg", 0.93), "JPEG", 0, top * pt, pageW, height * pt, undefined, "FAST");

      if (bandCanvas) {
        pdf.addImage(bandCanvas.toDataURL("image/jpeg", 0.93), "JPEG", 0, pageH - bandHeight * pt, pageW, bandHeight * pt, undefined, "FAST");
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(120, 126, 140);
      const lineY = pageH - (bandHeight + 12) * pt;
      pdf.text(meta.footerLabel, 45 * pt, lineY);
      pdf.text(`Page ${index + 1} of ${pages.length}`, pageW - 45 * pt, lineY, { align: "right" });
    });

    return pdf.output("blob");
  } finally {
    host.remove();
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const pdfFileName = (number: string) => `${number.replace(/[^\w\-]+/g, "_") || "document"}.pdf`;
