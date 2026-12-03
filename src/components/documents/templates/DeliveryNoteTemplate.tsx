import { documentTotals, formatLongDate } from "@/services/calc";
import {
  BulletSection, CompanySignature, CustomerBox, DocFooter, DocHeader, ItemsTable, PartyBox,
  SupplierBox, noteLines, type TemplateProps,
} from "./parts";

export function DeliveryNoteTemplate({ doc, settings }: TemplateProps) {
  const { totalQty } = documentTotals(doc);
  const units = [...new Set(doc.items.map((item) => item.uom.trim()).filter(Boolean))];
  return (
    <>
      <div className="doc-body">
        <DocHeader
          settings={settings}
          title="DELIVERY NOTE"
          meta={[
            ["Delivery Note No.", doc.number],
            ["Delivery Date", formatLongDate(doc.date)],
            ["PO Number", doc.poNumber],
            ["Reference", doc.reference],
          ]}
        />
        <div className="doc-parties cols-3" data-pdf-block>
          <SupplierBox title="Delivered By (Supplier) :" settings={settings} />
          <CustomerBox title="Deliver To :" doc={doc} />
          <PartyBox title="Delivery Location :">
            <div className="doc-box-line">{doc.deliveryLocation}</div>
          </PartyBox>
        </div>
        <ItemsTable doc={doc} quantitiesOnly />
        <div className="doc-total-qty" data-pdf-block>
          Total Delivery Quantity : {totalQty}
          {units.length === 1 ? ` ${units[0]}` : ""}
        </div>
        <BulletSection title="Additional Instructions :" lines={noteLines(doc.notes)} />
        <div className="doc-signs" data-pdf-block>
          <div className="doc-box">
            <div className="doc-box-head">Delivered By :</div>
            <div className="doc-sign-body">
              <CompanySignature settings={settings} date={doc.date} showName />
            </div>
          </div>
          <div className="doc-box">
            <div className="doc-box-head">Received By :</div>
            <div className="doc-sign-body">
              <div className="doc-sign-line" />
              <div className="doc-sign-cap">Name:</div>
              <div className="doc-sign-cap">Signature &amp; Date (received in good condition)</div>
            </div>
          </div>
        </div>
      </div>
      <DocFooter settings={settings} label={`DELIVERY NOTE  |  ${doc.number}`} />
    </>
  );
}
