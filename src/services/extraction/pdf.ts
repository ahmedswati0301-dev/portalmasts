import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { OcrEngine } from "./ocr";
import type { ExtractionProgress, TextLine, TextSegment } from "./types";

interface Glyphs {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
}

/** Groups PDF text runs into printed lines, then into columns separated by wide gaps. */
function toLines(runs: Glyphs[], pageWidth: number): TextLine[] {
  const rows: Array<{ y: number; runs: Glyphs[] }> = [];
  for (const run of [...runs].sort((a, b) => b.y - a.y)) {
    const row = rows.find((r) => Math.abs(r.y - run.y) < Math.max(2, run.h * 0.45));
    if (row) row.runs.push(run);
    else rows.push({ y: run.y, runs: [run] });
  }
  return rows
    .map((row) => {
      const segments: TextSegment[] = [];
      for (const run of row.runs.sort((a, b) => a.x - b.x)) {
        const last = segments[segments.length - 1];
        const x0 = run.x / pageWidth;
        const x1 = (run.x + run.w) / pageWidth;
        const gap = last ? run.x - last.x1 * pageWidth : 0;
        if (last && gap < Math.max(9, run.h * 1.1)) {
          last.text += `${gap > 0.8 && !last.text.endsWith(" ") ? " " : ""}${run.text}`;
          last.x1 = Math.max(last.x1, x1);
        } else {
          segments.push({ x0, x1, text: run.text });
        }
      }
      return {
        segments: segments
          .map((s) => ({ ...s, text: s.text.replace(/\s+/g, " ").trim() }))
          .filter((s) => s.text),
      };
    })
    .filter((line) => line.segments.length);
}

export interface PdfExtraction {
  lines: TextLine[];
  usedOcr: boolean;
  pageCount: number;
}

/**
 * Reads a PDF in the browser. Pages with a text layer are read directly; scanned pages
 * are drawn to a canvas and passed to OCR.
 */
export async function extractPdf(
  file: File,
  getOcr: () => Promise<OcrEngine>,
  onProgress: (p: ExtractionProgress) => void,
): Promise<PdfExtraction> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;
  const lines: TextLine[] = [];
  let usedOcr = false;
  try {
    const pages: Array<{ runs: Glyphs[]; width: number; scanned: boolean }> = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      onProgress({
        stage: `Checking page ${n} of ${pdf.numPages}`,
        progress: (n - 1) / pdf.numPages,
      });
      const page = await pdf.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const runs: Glyphs[] = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const transform = item.transform as number[];
        runs.push({
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          w: item.width,
          h: item.height || Math.abs(transform[3] ?? 10),
          text: item.str,
        });
      }
      const textLength = runs.reduce((sum, r) => sum + r.text.trim().length, 0);
      pages.push({
        runs,
        width: viewport.width,
        scanned: textLength < 40,
      });
    }
    const scannedPages = pages.filter((page) => page.scanned).length;
    if (scannedPages > 8) {
      throw new Error(
        "This scanned PDF has more than 8 pages. Split it into smaller files and try again.",
      );
    }
    for (let n = 1; n <= pages.length; n++) {
      onProgress({
        stage: `Reading page ${n} of ${pdf.numPages}`,
        progress: (n - 1) / pdf.numPages,
      });
      const page = await pdf.getPage(n);
      const pageInfo = pages[n - 1];
      if (!pageInfo) continue;
      if (!pageInfo.scanned) {
        lines.push(...toLines(pageInfo.runs, pageInfo.width));
        continue;
      }
      // Scanned page: no usable text layer, so render it and read it with OCR.
      usedOcr = true;
      const scaled = page.getViewport({ scale: 2.5 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(scaled.width);
      canvas.height = Math.ceil(scaled.height);
      await page.render({ canvas, viewport: scaled }).promise;
      const ocr = await getOcr();
      lines.push(...(await ocr.recognize(canvas, canvas.width)));
    }
  } finally {
    await task.destroy();
  }
  return { lines, usedOcr, pageCount: pdf.numPages };
}
