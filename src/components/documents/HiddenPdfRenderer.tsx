import { useEffect, useRef } from "react";
import { downloadBlob, pdfFileName, renderDocumentPdf } from "@/services/pdf/generate";
import type { CompanySettings, DocumentRecord } from "@/types";
import { DocumentTemplate, pdfFooterLabel } from "./templates";

/** Renders a saved document off-screen, downloads it as a PDF, then reports back. */
export function HiddenPdfRenderer({ doc, settings, onDone }: { doc: DocumentRecord; settings: CompanySettings; onDone: (ok: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  useEffect(() => {
    if (!ref.current || started.current) return;
    started.current = true;
    renderDocumentPdf(ref.current, { footerLabel: pdfFooterLabel(doc) })
      .then((blob) => {
        downloadBlob(blob, pdfFileName(doc.number));
        onDone(true);
      })
      .catch(() => onDone(false));
  }, [doc, onDone]);
  return (
    <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px]">
      <DocumentTemplate
        ref={ref}
        doc={doc}
        settings={settings}
        template={settings.documentTemplate ?? "default"}
      />
    </div>
  );
}
