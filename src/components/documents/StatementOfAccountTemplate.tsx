import { amountInWords, formatLongDate, formatNumber, formatShortDate } from "@/services/calc";
import type { CompanySettings, Party } from "@/types";
import type { StatementInvoice } from "@/services/statement-of-account";
import {
  CompanySignature,
  CustomerBox,
  DocHeader,
  KeyValue,
  PartyBox,
  SupplierBox,
} from "./templates/parts";
import { totalStatementInvoices } from "@/services/statement-of-account";

export function StatementOfAccountTemplate({
  invoices,
  settings,
  statementDate,
  currency,
  clientDetails,
}: {
  invoices: StatementInvoice[];
  settings: CompanySettings;
  statementDate: string;
  currency: string;
  clientDetails: Party;
}) {
  const customersByName = new Map<string, StatementInvoice["document"]>();
  invoices.forEach(({ document }) => {
    const key = document.customer.name.trim().toLocaleLowerCase() || document.id;
    customersByName.set(key, document);
  });
  const customers = [...customersByName.values()].sort((a, b) =>
    a.customer.name.localeCompare(b.customer.name),
  );
  const total = totalStatementInvoices(invoices);
  const isOutstandingTotal =
    invoices.length > 0 &&
    invoices.every(
      ({ paymentStatus }) => paymentStatus === "unpaid" || paymentStatus === "processing",
    );
  const totalLabel = isOutstandingTotal ? "Total Outstanding Amount" : "Total Amount";
  const hasClientDetails = Object.values(clientDetails).some((value) => value.trim());
  const allBankRows: Array<[string, string]> = [
    ["Bank Name", settings.bank.bankName],
    ["Account Type", settings.bank.accountType],
    ["Account Name", settings.bank.accountName],
    ["Account Currency / Swift Code", settings.bank.currencySwift],
    ["Account Number", settings.bank.accountNumber],
    ["IBAN", settings.bank.iban],
  ];
  const bankRows = allBankRows.filter(([, value]) => value);

  return (
    <>
      <div className="doc-body">
        <DocHeader
          settings={settings}
          title="STATEMENT OF ACCOUNT"
          meta={[
            ["Statement Date", formatLongDate(statementDate)],
            ["Currency", currency],
            ["Invoices", String(invoices.length)],
          ]}
        />
        <div className="doc-parties cols-2" data-pdf-block>
          <SupplierBox title="Supplier Details :" settings={settings} />
          {hasClientDetails ? (
            <PartyBox title="Client (Bill To) Details :">
              <div className="doc-box-name">{clientDetails.name || "—"}</div>
              {clientDetails.address && <div className="doc-box-line">{clientDetails.address}</div>}
              {clientDetails.trn && (
                <KeyValue k="TRN" strong>
                  {clientDetails.trn}
                </KeyValue>
              )}
              {clientDetails.attention && (
                <KeyValue k="Attention">{clientDetails.attention}</KeyValue>
              )}
              {clientDetails.phone && <KeyValue k="Contact">{clientDetails.phone}</KeyValue>}
              {clientDetails.email && <KeyValue k="Email">{clientDetails.email}</KeyValue>}
            </PartyBox>
          ) : customers.length === 1 ? (
            <CustomerBox title="Client (Bill To) Details :" doc={customers[0]} />
          ) : customers.length > 1 ? (
            <PartyBox title="Client (Bill To) Details :">
              <div className="doc-box-name">Multiple Customers</div>
              <KeyValue k="Customers">{customers.length}</KeyValue>
              <div className="doc-box-line">
                {customers.map(({ customer }) => customer.name || "Unnamed customer").join(", ")}
              </div>
              <div className="doc-box-line">
                See the invoice table below for each customer's details.
              </div>
            </PartyBox>
          ) : (
            <PartyBox title="Client (Bill To) Details :">
              <div className="doc-box-name">—</div>
            </PartyBox>
          )}
        </div>
        <table className="doc-table">
          <thead>
            <tr data-pdf-block>
              <th>#</th>
              <th>Invoice Date</th>
              <th>Invoice No.</th>
              <th>Customer</th>
              <th>PO Number</th>
              <th>Amount ({currency})</th>
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 && (
              <tr data-pdf-block>
                <td colSpan={6} className="doc-empty-row">
                  No invoices selected for this statement.
                </td>
              </tr>
            )}
            {invoices.map(({ document, amount }, index) => (
              <tr key={document.id} data-pdf-block>
                <td className="num">{index + 1}</td>
                <td className="num">{formatShortDate(document.date)}</td>
                <td className="desc">{document.number}</td>
                <td className="desc">{document.customer.name}</td>
                <td className="desc">{document.poNumber || "—"}</td>
                <td className="amount">{formatNumber(amount)}</td>
              </tr>
            ))}
            <tr className="doc-statement-total" data-pdf-block>
              <td colSpan={5}>
                {totalLabel} ({currency})
              </td>
              <td>{formatNumber(total)}</td>
            </tr>
          </tbody>
        </table>
        <div className="doc-summary" data-pdf-block>
          <div className="doc-words">
            <div className="h">Amount in Words :</div>
            <div>{amountInWords(total, currency)}</div>
          </div>
        </div>
        {bankRows.length > 0 && (
          <table className="doc-bank" data-pdf-block>
            <thead>
              <tr>
                <th colSpan={2}>Bank Details :</th>
              </tr>
            </thead>
            <tbody>
              {bankRows.map(([label, value]) => (
                <tr key={label}>
                  <td className="k">{label}</td>
                  <td className="v">
                    <b>:</b>&nbsp;&nbsp; {value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="doc-sign-free" data-pdf-block>
          <CompanySignature settings={settings} date={statementDate} showName />
        </div>
        <div className="doc-pageline">
          <span>STATEMENT OF ACCOUNT</span>
          <span>As of {formatLongDate(statementDate)}</span>
        </div>
      </div>
      <div className="doc-footer">
        <span className="thanks">Thanks for Your Business</span>
        <span className="wedge" />
        <span className="web">{settings.website ? `Web: ${settings.website}` : ""}</span>
      </div>
    </>
  );
}
