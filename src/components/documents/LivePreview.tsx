import { Download, ExternalLink, Loader2, MessageCircle } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { fitDocumentToOnePage, PAGE_WIDTH } from "@/services/pdf/generate";
import type { CompanySettings, DocumentRecord } from "@/types";
import { DocumentTemplate, type DocumentTemplateStyle } from "./templates";

interface Props {
  doc: DocumentRecord;
  settings: CompanySettings;
  template: DocumentTemplateStyle;
  pageRef: RefObject<HTMLDivElement | null>;
  fitOnePage: boolean;
  busy: boolean;
  onOpen: () => void;
  onDownload: () => void;
  onWhatsApp: () => void;
}

/** The A4 page, shrunk to fit the panel. The PDF is made from the same element at full size. */
export function LivePreview({
  doc,
  settings,
  template,
  pageRef,
  fitOnePage,
  busy,
  onOpen,
  onDownload,
  onWhatsApp,
}: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.6);
  const [pageHeight, setPageHeight] = useState(1123);

  useLayoutEffect(() => {
    const page = pageRef.current;
    const body = page?.querySelector<HTMLElement>(".doc-body");
    if (!page || !body) return;

    if (fitOnePage) fitDocumentToOnePage(page);
    else {
      body.style.removeProperty("zoom");
      body.style.removeProperty("width");
      page.style.removeProperty("--doc-fit-scale");
    }
  }, [doc, fitOnePage, pageRef, settings]);

  useEffect(() => {
    const frame = frameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;
    const measure = () => {
      setScale(Math.min(1, frame.clientWidth / PAGE_WIDTH));
      setPageHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, [pageRef]);

  return (
    <section className="rounded-md border border-border bg-card shadow-card xl:sticky xl:top-4">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
        <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
          Live Preview
        </h2>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onOpen} disabled={busy}>
            <ExternalLink /> Open
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onWhatsApp} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}
            WhatsApp PDF
          </Button>
          <Button type="button" size="sm" onClick={onDownload} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Download />} Download PDF
          </Button>
        </div>
      </header>
      <div className="max-h-[calc(100vh-10rem)] overflow-y-auto bg-muted p-2">
        <div
          ref={frameRef}
          className="overflow-hidden shadow-card"
          style={{ height: pageHeight * scale }}
        >
          <div
            style={{ width: PAGE_WIDTH, transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            <DocumentTemplate
              ref={pageRef}
              doc={doc}
              settings={settings}
              fitOnePage={fitOnePage}
              template={template}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
