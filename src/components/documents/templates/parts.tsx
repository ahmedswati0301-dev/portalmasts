import {
  CalendarDays,
  Coins,
  FileText,
  Globe,
  Hash,
  Mail,
  MapPin,
  Phone,
  Receipt,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { amountInWords, documentTotals, formatNumber, formatShortDate, lineAmount } from "@/services/calc";
import type { CompanySettings, DocumentRecord, DocumentTemplateStyle } from "@/types";

export type { DocumentTemplateStyle } from "@/types";

export interface TemplateProps {
  doc: DocumentRecord;
  settings: CompanySettings;
  fitOnePage?: boolean;
  template?: DocumentTemplateStyle;
}

export const noteLines = (notes: string) =>
  notes
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export function KeyValue({ k, children, strong }: { k: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="doc-kv">
      <span className="k">{k}</span>
      <span className="c">:</span>
      <span className={strong ? "v strong" : "v"}>{children}</span>
    </div>
  );
}

export function DocHeader({ settings, title, meta }: { settings: CompanySettings; title: string; meta: Array<[string, string]> }) {
  return (
    <div className="doc-head" data-pdf-block>
      <div className="doc-head-left">
        {settings.logo ? (
          <img className="doc-logo" src={settings.logo} alt={settings.name} />
        ) : (
          <div className="doc-names">
            {settings.nameArabic && (
              <div className="ar" dir="rtl">
                {settings.nameArabic}
              </div>
            )}
            <div className="en">{settings.name}</div>
          </div>
        )}
        <ul className="doc-contact">
          {settings.address && (
            <li className="doc-contact-address">
              <MapPin className="doc-contact-icon" aria-hidden="true" />
              <span>P.O. Box : {settings.address}</span>
            </li>
          )}
          {settings.email && (
            <li className="doc-contact-email">
              <Mail className="doc-contact-icon" aria-hidden="true" />
              <span>Email : {settings.email}</span>
            </li>
          )}
          {settings.phone && (
            <li className="doc-contact-phone">
              <Phone className="doc-contact-icon" aria-hidden="true" />
              <span>Tel : {settings.phone}</span>
            </li>
          )}
          {settings.trn && (
            <li className="doc-contact-trn">
              <FileText className="doc-contact-icon" aria-hidden="true" />
              <span>TRN : {settings.trn}</span>
            </li>
          )}
          {settings.supplierNo && (
            <li className="doc-contact-supplier">
              <Hash className="doc-contact-icon" aria-hidden="true" />
              <span>Supplier No. : {settings.supplierNo}</span>
            </li>
          )}
        </ul>
      </div>
      <div className="doc-head-right">
        <div className={`doc-banner doc-banner--${title.toLowerCase().replace(/\s+/g, "-")}`}>
          <span className="stripe" />
          <span className="bg" />
          <span className="title">{title}</span>
        </div>
        <table className="doc-meta">
          <tbody>
            {meta.map(([label, value]) => {
              const normalized = label.toLowerCase();
              const Icon = normalized.includes("date")
                ? CalendarDays
                : normalized.includes("currency")
                  ? Coins
                  : normalized.includes("reference") || normalized.includes("validity")
                    ? FileText
                    : Receipt;
              return (
                <tr key={label}>
                  <td className="k">
                    <Icon className="doc-meta-icon" aria-hidden="true" />
                    <span>{label}</span>
                  </td>
                  <td className="c">:</td>
                  <td>{value}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PartyBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="doc-box">
      <div className="doc-box-head">{title}</div>
      <div className="doc-box-body">{children}</div>
    </div>
  );
}

export function SupplierBox({ title, settings }: { title: string; settings: CompanySettings }) {
  return (
    <PartyBox title={title}>
      <div className="doc-box-name">{settings.name}</div>
      {settings.address && <KeyValue k="P.O. Box">{settings.address}</KeyValue>}
      {settings.trn && <KeyValue k="TRN">{settings.trn}</KeyValue>}
      {settings.phone && <KeyValue k="Contact">{settings.phone}</KeyValue>}
      {settings.email && <KeyValue k="Email">{settings.email}</KeyValue>}
    </PartyBox>
  );
}

export function CustomerBox({ title, doc }: { title: string; doc: DocumentRecord }) {
  const c = doc.customer;
  return (
    <PartyBox title={title}>
      <div className="doc-box-name">{c.name || "—"}</div>
      {c.address && <div className="doc-box-line">{c.address}</div>}
      {c.trn && (
        <KeyValue k="TRN" strong>
          {c.trn}
        </KeyValue>
      )}
      {c.attention && <KeyValue k="Attention">{c.attention}</KeyValue>}
      {c.phone && <KeyValue k="Contact">{c.phone}</KeyValue>}
      {c.email && <KeyValue k="Email">{c.email}</KeyValue>}
    </PartyBox>
  );
}

/** Line items. Prices are shown unless `quantitiesOnly`; the code column appears when any item has one. */
export function ItemsTable({ doc, quantitiesOnly }: { doc: DocumentRecord; quantitiesOnly?: boolean }) {
  const showCode = quantitiesOnly || doc.items.some((item) => item.code.trim());
  return (
    <table className="doc-table">
      <thead>
        <tr data-pdf-block>
          <th>#</th>
          {showCode && <th>Item Code</th>}
          <th>Description</th>
          <th>Qty</th>
          <th>UOM</th>
          {!quantitiesOnly && <th>Unit Price ({doc.currency})</th>}
          {!quantitiesOnly && <th>Amount ({doc.currency})</th>}
        </tr>
      </thead>
      <tbody>
        {doc.items.map((item, index) => (
          <tr key={item.id} data-pdf-block>
            <td className="num">{index + 1}</td>
            {showCode && <td className="code">{item.code}</td>}
            <td className="desc">{item.description}</td>
            <td className={quantitiesOnly ? "qty strong" : "qty"}>{item.qty}</td>
            <td className="uom">{item.uom}</td>
            {!quantitiesOnly && <td className="price">{formatNumber(item.unitPrice)}</td>}
            {!quantitiesOnly && <td className="amount">{formatNumber(lineAmount(item))}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MoneySummary({ doc }: { doc: DocumentRecord }) {
  const totals = documentTotals(doc);
  return (
    <div className="doc-summary" data-pdf-block>
      <div className="doc-words">
        <div className="h">Amount in Words :</div>
        <div>{amountInWords(totals.total, doc.currency)}</div>
      </div>
      <table className="doc-totals">
        <tbody>
          <tr>
            <td>Subtotal ({doc.currency})</td>
            <td>{formatNumber(totals.subtotal)}</td>
          </tr>
          <tr>
            <td>
              VAT @ {doc.vatPercent}% ({doc.currency})
            </td>
            <td>{formatNumber(totals.vat)}</td>
          </tr>
          <tr className="grand">
            <td>Grand Total ({doc.currency})</td>
            <td>{formatNumber(totals.total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function BulletSection({ title, lines }: { title: string; lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div data-pdf-block>
      <div className="doc-section-h">{title}</div>
      <ul className="doc-bullets">
        {lines.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/** The company's signature and stamp above a signing line. */
export function CompanySignature({ settings, date, showName }: { settings: CompanySettings; date: string; showName?: boolean }) {
  return (
    <>
      <div className="doc-sign-art">
        {settings.signature && <img className="sig" src={settings.signature} alt="" />}
        {settings.stamp && <img className="stamp" src={settings.stamp} alt="" />}
      </div>
      <div className="doc-sign-line" />
      <div className="doc-sign-cap">Authorized Signature &amp; Stamp</div>
      {showName && settings.signatoryName && (
        <div className="doc-sign-cap">
          <b>{settings.signatoryName}</b>
        </div>
      )}
      <div className="doc-sign-cap">Date: {formatShortDate(date)}</div>
    </>
  );
}

export function DocFooter({ settings, label }: { settings: CompanySettings; label: string }) {
  const details: Array<{ icon: LucideIcon; label: string; value: string }> = [];
  if (settings.website) details.push({ icon: Globe, label: "Website", value: settings.website });
  if (settings.email) details.push({ icon: Mail, label: "Email", value: settings.email });
  if (settings.phone) details.push({ icon: Phone, label: "Phone", value: settings.phone });
  if (settings.address) details.push({ icon: MapPin, label: "Address", value: settings.address });
  return (
    <>
      <div className="doc-pageline">
        <span>{label}</span>
        <span>Page 1 of 1</span>
      </div>
      <div className="doc-footer">
        <span className="thanks">Thanks for Your Business</span>
        <span className="wedge" />
        <div className="doc-footer-details">
          {details.map(({ icon: Icon, label: detailLabel, value }) => (
            <span className="doc-footer-detail" key={detailLabel}>
              <Icon aria-hidden="true" />
              <span>{value}</span>
            </span>
          ))}
        </div>
        <span className="web">{settings.website ? `Web: ${settings.website}` : ""}</span>
      </div>
    </>
  );
}
