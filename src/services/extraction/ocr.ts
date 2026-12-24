import type { ExtractionProgress, TextLine, TextSegment } from "./types";

type ImageSource = File | Blob | HTMLCanvasElement;

interface OcrWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
interface OcrLine {
  words?: OcrWord[];
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
interface OcrBlock {
  paragraphs?: Array<{ lines?: OcrLine[] }>;
}

export interface OcrEngine {
  recognize(image: ImageSource, pageWidth: number): Promise<TextLine[]>;
  close(): Promise<void>;
}

/** Words on one printed row, split into columns wherever the gap is wider than the text is tall. */
function toLines(blocks: OcrBlock[], pageWidth: number): TextLine[] {
  const rows = blocks
    .flatMap((b) => b.paragraphs ?? [])
    .flatMap((p) => p.lines ?? [])
    .filter((l) => l.words?.length)
    .sort((a, b) => a.bbox.y0 - b.bbox.y0);

  // Tesseract returns each column as its own line; put lines at the same height back together.
  const merged: Array<{ y: number; h: number; words: OcrWord[] }> = [];
  for (const row of rows) {
    const h = row.bbox.y1 - row.bbox.y0;
    const mid = (row.bbox.y0 + row.bbox.y1) / 2;
    const same = merged.find((m) => Math.abs(m.y - mid) < Math.min(m.h, h) * 0.5);
    if (same) same.words.push(...(row.words ?? []));
    else merged.push({ y: mid, h, words: [...(row.words ?? [])] });
  }

  return merged
    .sort((a, b) => a.y - b.y)
    .map(({ words, h }) => {
      const segments: TextSegment[] = [];
      for (const word of [...words].sort((a, b) => a.bbox.x0 - b.bbox.x0)) {
        const text = word.text.trim();
        if (!text) continue;
        const last = segments[segments.length - 1];
        const x0 = word.bbox.x0 / pageWidth;
        const x1 = word.bbox.x1 / pageWidth;
        if (last && x0 - last.x1 < (h * 1.6) / pageWidth) {
          last.text += ` ${text}`;
          last.x1 = x1;
        } else {
          segments.push({ x0, x1, text });
        }
      }
      return { segments };
    })
    .filter((line) => line.segments.length);
}

/**
 * Starts Tesseract in the browser. The engine and its English language data are downloaded
 * on first use (then cached by the browser); nothing is sent to a server.
 */
export async function createOcrEngine(
  onProgress: (p: ExtractionProgress) => void,
): Promise<OcrEngine> {
  const { createWorker } = await import("tesseract.js");
  let label = "Reading text";
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/tesseract-core-lstm.wasm.js",
    langPath: "/ocr",
    gzip: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress({ stage: label, progress: m.progress });
      else onProgress({ stage: "Preparing the text reader", progress: m.progress * 0.3 });
    },
  });
  return {
    async recognize(image, pageWidth) {
      label = "Reading text from the image";
      const { data } = await worker.recognize(image, {}, { blocks: true, text: true });
      const blocks = (data.blocks ?? []) as OcrBlock[];
      const lines = toLines(blocks, pageWidth);
      if (lines.length) return lines;
      // No word positions available: fall back to plain lines.
      return (data.text ?? "")
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({ segments: [{ x0: 0, x1: 1, text }] }));
    },
    async close() {
      await worker.terminate();
    },
  };
}

export async function imageWidth(file: Blob): Promise<number> {
  const bitmap = await createImageBitmap(file);
  const width = bitmap.width;
  bitmap.close();
  return width;
}
