import { formatLongDate } from "@/services/calc";
import {
  BulletSection, CompanySignature, CustomerBox, DocFooter, DocHeader, ItemsTable, MoneySummary,
  SupplierBox, noteLines, type TemplateProps,
} from "./parts";

export function TaxInvoiceTemplate({ doc, settings }: TemplateProps) {
  const bank = settings.bank;
  const bankRows: Array<[string, string, boolean]> = [
    ["Bank Name", bank.bankName, false],
    ["Account Type", bank.accountType, false],
    ["Account Name", bank.accountName, false],
    ["Account Currency / Swift Code", bank.currencySwift, false],
    ["Account Number", bank.accountNumber, true],
    ["IBAN", bank.iban, true],
  ];
  const shownBank = bankRows.filter(([, value]) => value);
  return (
    <>
      <div className="doc-body">
        <DocHeader
          settings={settings}
          title="TAX INVOICE"
          meta={[
            ["Invoice No.", doc.number],
            ["Invoice Date", formatLongDate(doc.date)],
            ["PO / Reference", [doc.poNumber, doc.reference].filter(Boolean).join(" / ")],
            ["Currency", doc.currency],
          ]}
        />
        <div className="doc-parties cols-2 doc-parties--invoice" data-pdf-block>
          <SupplierBox title="Supplier (Seller) Details :" settings={settings} />
          <CustomerBox title="Client (Bill To) Details :" doc={doc} />
        </div>
        <ItemsTable doc={doc} />
        <MoneySummary doc={doc} />
        {doc.paymentTerms && (
          <div data-pdf-block>
            <div className="doc-section-h">Payment Terms :</div>
            <div className="doc-plain">{doc.paymentTerms}</div>
          </div>
        )}
        <BulletSection title="Terms & Conditions :" lines={noteLines(doc.notes)} />
        <div className="doc-sign-free" data-pdf-block>
          <CompanySignature settings={settings} date={doc.date} />
        </div>
        {shownBank.length > 0 && (
          <table className="doc-bank" data-pdf-block>
            <thead>
              <tr>
                <th colSpan={2}>Bank Details :</th>
              </tr>
            </thead>
            <tbody>
              {shownBank.map(([label, value, strong]) => (
                <tr key={label}>
                  <td className="k">{label}</td>
                  <td className={strong ? "v strong" : "v"}>
                    <b>:</b>&nbsp;&nbsp; {value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <DocFooter settings={settings} label={`TAX INVOICE  |  ${doc.number}`} />
    </>
  );
}
