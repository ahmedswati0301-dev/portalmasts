import { formatLongDate } from "@/services/calc";
import {
  BulletSection, CompanySignature, CustomerBox, DocFooter, DocHeader, ItemsTable, KeyValue,
  MoneySummary, PartyBox, noteLines, type TemplateProps,
} from "./parts";

export function QuotationTemplate({ doc, settings }: TemplateProps) {
  return (
    <>
      <div className="doc-body">
        <DocHeader
          settings={settings}
          title="QUOTATION"
          meta={[
            ["Quote No.", doc.number],
            ["Date", formatLongDate(doc.date)],
            ["Validity", doc.validity],
            ["Reference", doc.reference || doc.poNumber],
          ]}
        />
        <div className="doc-parties cols-2" data-pdf-block>
          <CustomerBox title="Quotation To :" doc={doc} />
          <PartyBox title="Quotation Details :">
            <KeyValue k="Payment">{doc.paymentTerms}</KeyValue>
            <KeyValue k="Validity">{doc.validity}</KeyValue>
            {doc.poNumber && doc.reference && <KeyValue k="PO Number">{doc.poNumber}</KeyValue>}
          </PartyBox>
        </div>
        <ItemsTable doc={doc} />
        <MoneySummary doc={doc} />
        <BulletSection title="Terms & Conditions :" lines={noteLines(doc.notes)} />
        <div className="doc-signs" data-pdf-block>
          <div className="doc-box">
            <div className="doc-box-head">For {settings.name}</div>
            <div className="doc-sign-body">
              <CompanySignature settings={settings} date={doc.date} />
            </div>
          </div>
          <div className="doc-box">
            <div className="doc-box-head">Accepted By (Client) :</div>
            <div className="doc-sign-body">
              <div className="doc-sign-line" />
              <div className="doc-sign-cap">{doc.customer.name}</div>
              <div className="doc-sign-cap">Authorized Signature &amp; Stamp &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date:</div>
            </div>
          </div>
        </div>
      </div>
      <DocFooter settings={settings} label={`QUOTATION  |  ${doc.number}`} />
    </>
  );
}
