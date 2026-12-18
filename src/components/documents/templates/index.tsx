import { forwardRef } from "react";
import { DOC_LABELS } from "@/types";
import { DeliveryNoteTemplate } from "./DeliveryNoteTemplate";
import { QuotationTemplate } from "./QuotationTemplate";
import { TaxInvoiceTemplate } from "./TaxInvoiceTemplate";
import type { DocumentTemplateStyle, TemplateProps } from "./parts";
export type { DocumentTemplateStyle } from "./parts";

/** The printable A4 page for any document type. The ref is what the PDF generator photographs. */
export const DocumentTemplate = forwardRef<HTMLDivElement, TemplateProps>(function DocumentTemplate(
  { doc, settings, fitOnePage = false, template = "default" },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`doc doc--template-${template}${fitOnePage ? " doc--fit-one-page" : ""}`}
      data-testid="document-page"
    >
      {doc.type === "quotation" && <QuotationTemplate doc={doc} settings={settings} />}
      {doc.type === "delivery_note" && <DeliveryNoteTemplate doc={doc} settings={settings} />}
      {doc.type === "tax_invoice" && <TaxInvoiceTemplate doc={doc} settings={settings} />}
    </div>
  );
});

export const pdfFooterLabel = (doc: TemplateProps["doc"]) =>
  `${DOC_LABELS[doc.type].toUpperCase()}  |  ${doc.number}`;
