import { createOcrEngine, imageWidth, type OcrEngine } from "./ocr";
import { linesToText, parseDocument } from "./parse";
import { extractPdf } from "./pdf";
import type { ExtractionProgress, ExtractionResult, OwnCompany, TextLine } from "./types";
import type { DocType } from "@/types";

export type { ExtractedFields, ExtractedItem, ExtractionProgress, ExtractionResult } from "./types";
export { countFound } from "./parse";

export const EXTRACTION_ACCEPT =
  ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * Reads a JPG, PNG or PDF entirely in the browser and returns the fields found in it.
 * Throws an Error with a message that is safe to show to the user.
 */
export async function extractFromFile(
  file: File,
  own: OwnCompany,
  type: DocType,
  onProgress: (p: ExtractionProgress) => void,
): Promise<ExtractionResult> {
  const name = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  const isImage = /^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/.test(name);
  if (!isPdf && !isImage) throw new Error("Choose a JPG, PNG or PDF file.");
  if (file.size > MAX_BYTES)
    throw new Error("That file is larger than 25 MB. Choose a smaller one.");

  let engine: OcrEngine | null = null;
  const getOcr = async () => {
    try {
      engine ??= await createOcrEngine(onProgress);
      return engine;
    } catch {
      throw new Error(
        "The local text reader could not start. Please reload the app and try again.",
      );
    }
  };

  try {
    onProgress({ stage: "Opening the file", progress: 0 });
    let lines: TextLine[];
    let usedOcr = false;
    let pageCount = 1;
    if (isPdf) {
      let result;
      try {
        result = await extractPdf(file, getOcr, onProgress);
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("This scanned PDF")) throw error;
        if (error instanceof Error && error.message.startsWith("The text reader")) throw error;
        throw new Error("This PDF could not be opened. It may be damaged or password protected.");
      }
      lines = result.lines;
      usedOcr = result.usedOcr;
      pageCount = result.pageCount;
    } else {
      usedOcr = true;
      const ocr = await getOcr();
      lines = await ocr.recognize(file, await imageWidth(file));
    }
    onProgress({ stage: "Matching text to the form", progress: 1 });
    const text = linesToText(lines);
    if (text.replace(/\s/g, "").length < 10) {
      throw new Error(
        "No readable text was found. Try a sharper scan or a higher-resolution image.",
      );
    }
    return { text, lines, fields: parseDocument(lines, own, type), usedOcr, pageCount };
  } finally {
    await (engine as OcrEngine | null)?.close();
  }
}
