import { Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PageTitle } from "@/components/common/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFinancialDocuments, useProfitLossRecords, useSettings } from "@/hooks/use-data";
import { formatMoney, formatShortDate, todayIso } from "@/services/calc";
import type { Party } from "@/types";
import {
  filterStatementInvoices,
  getStatementInvoices,
  totalStatementInvoices,
  type StatementPaymentFilter,
} from "@/services/statement-of-account";
import { downloadBlob, PAGE_HEIGHT, PAGE_WIDTH, renderDocumentPdf } from "@/services/pdf/generate";
import { StatementOfAccountTemplate } from "./StatementOfAccountTemplate";

export function StatementOfAccountStudio() {
  const settings = useSettings();
  const documents = useFinancialDocuments();
  const records = useProfitLossRecords();
  const pageRef = useRef<HTMLDivElement>(null);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statementDate, setStatementDate] = useState(todayIso);
  const [paymentStatus, setPaymentStatus] = useState<StatementPaymentFilter>("all");
  const [clientDetails, setClientDetails] = useState<Party>({
    name: "",
    address: "",
    attention: "",
    trn: "",
    phone: "",
    email: "",
  });
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const [previewHeight, setPreviewHeight] = useState(PAGE_HEIGHT);

  const statementInvoices = useMemo(
    () => getStatementInvoices(documents.data ?? [], records.data ?? []),
    [documents.data, records.data],
  );
  const filteredInvoices = useMemo(
    () =>
      filterStatementInvoices(statementInvoices, {
        fromDate,
        toDate,
        paymentStatus,
      }),
    [statementInvoices, fromDate, toDate, paymentStatus],
  );
  const visibleInvoices = filteredInvoices.filter(
    ({ document }) => selectedIds === null || selectedIds.includes(document.id),
  );
  const allVisibleSelected =
    filteredInvoices.length > 0 &&
    filteredInvoices.every(
      ({ document }) => selectedIds === null || selectedIds.includes(document.id),
    );
  const total = totalStatementInvoices(visibleInvoices);
  const loading = settings.isLoading || documents.isLoading || records.isLoading;
  const error = settings.error ?? documents.error ?? records.error;

  useEffect(() => {
    const frame = previewFrameRef.current;
    const page = pageRef.current;
    if (!frame || !page) return;

    const measure = () => {
      setPreviewScale(Math.min(1, frame.clientWidth / PAGE_WIDTH));
      setPreviewHeight(page.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, [visibleInvoices.length, settings.data, statementDate]);

  const toggleInvoice = (id: string, checked: boolean) => {
    const next = new Set(selectedIds ?? statementInvoices.map(({ document }) => document.id));
    if (checked) next.add(id);
    else next.delete(id);
    setSelectedIds([...next]);
  };

  const updateClientDetail = (field: keyof Party, value: string) => {
    setClientDetails((current) => ({ ...current, [field]: value }));
  };

  const toggleVisibleInvoices = () => {
    const next = new Set(selectedIds ?? statementInvoices.map(({ document }) => document.id));
    if (allVisibleSelected) {
      filteredInvoices.forEach(({ document }) => next.delete(document.id));
    } else {
      filteredInvoices.forEach(({ document }) => next.add(document.id));
    }
    setSelectedIds([...next]);
  };

  const createPdf = async () => {
    if (!settings.data) return;
    if (!pageRef.current) throw new Error("The statement preview is not ready.");
    return renderDocumentPdf(pageRef.current, {
      footerLabel: `STATEMENT OF ACCOUNT | ${formatShortDate(statementDate)}`,
    });
  };

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const blob = await createPdf();
      if (!blob) return;
      downloadBlob(blob, `statement-of-account-${statementDate}.pdf`);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "The PDF could not be created.");
    } finally {
      setPdfBusy(false);
    }
  };

  const openPdf = async () => {
    const tab = window.open("", "_blank");
    if (!tab) {
      toast.error("Your browser blocked the new tab. Allow pop-ups or use Download PDF.");
      return;
    }

    setPdfBusy(true);
    try {
      const blob = await createPdf();
      if (!blob) {
        tab.close();
        return;
      }
      const url = URL.createObjectURL(blob);
      tab.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      tab.close();
      toast.error(reason instanceof Error ? reason.message : "The PDF could not be created.");
    } finally {
      setPdfBusy(false);
    }
  };

  const pdfDisabled = !settings.data || !statementDate || Boolean(error) || pdfBusy;

  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-2">
      <div className="min-w-0 space-y-5">
        <PageTitle icon={FileText}>Statement of Account</PageTitle>

        {error && (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            {error instanceof Error ? error.message : "Statement data could not be loaded."}
          </p>
        )}

        <section className="space-y-5 rounded-md border border-border bg-card p-5 shadow-card">
          <header className="border-b border-border pb-3">
            <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
              Statement Filters
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Filter invoices across all customers by date and payment status.
            </p>
          </header>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="statement-from">Invoice date from</Label>
              <Input
                id="statement-from"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-to">Invoice date to</Label>
              <Input
                id="statement-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-status">Payment status</Label>
              <select
                id="statement-status"
                value={paymentStatus}
                onChange={(event) => setPaymentStatus(event.target.value as StatementPaymentFilter)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="all">All statuses</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
                <option value="processing">Processing</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-date">Statement date</Label>
              <Input
                id="statement-date"
                type="date"
                value={statementDate}
                onChange={(event) => setStatementDate(event.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-border bg-card p-5 shadow-card">
          <header className="border-b border-border pb-3">
            <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
              Client (Bill To) Details
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Optional recipient details for the statement. These do not change invoice filters.
            </p>
          </header>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="statement-client-name">Client name</Label>
              <Input
                id="statement-client-name"
                value={clientDetails.name}
                onChange={(event) => updateClientDetail("name", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-client-address">Address</Label>
              <Input
                id="statement-client-address"
                value={clientDetails.address}
                onChange={(event) => updateClientDetail("address", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-client-trn">TRN</Label>
              <Input
                id="statement-client-trn"
                value={clientDetails.trn}
                onChange={(event) => updateClientDetail("trn", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-client-attention">Attention</Label>
              <Input
                id="statement-client-attention"
                value={clientDetails.attention}
                onChange={(event) => updateClientDetail("attention", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-client-phone">Contact number</Label>
              <Input
                id="statement-client-phone"
                type="tel"
                value={clientDetails.phone}
                onChange={(event) => updateClientDetail("phone", event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="statement-client-email">Email</Label>
              <Input
                id="statement-client-email"
                type="email"
                value={clientDetails.email}
                onChange={(event) => updateClientDetail("email", event.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="min-w-0 space-y-4 rounded-md border border-border bg-card p-5 shadow-card">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
                Invoices
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {visibleInvoices.length} selected of {filteredInvoices.length} matching
              </p>
            </div>
            {!loading && filteredInvoices.length > 0 && (
              <Button type="button" variant="outline" size="sm" onClick={toggleVisibleInvoices}>
                {allVisibleSelected ? "Deselect matching" : "Select matching"}
              </Button>
            )}
          </header>

          {loading ? (
            <p className="py-5 text-sm text-muted-foreground" role="status">
              Loading invoices…
            </p>
          ) : statementInvoices.length === 0 ? (
            <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">
              No saved tax invoices or Profit &amp; Loss invoice records were found.
            </p>
          ) : filteredInvoices.length ? (
            <div className="max-h-[440px] overflow-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="sticky top-0 bg-card text-xs text-muted-foreground">
                  <tr>
                    <th className="w-8 py-2" scope="col">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="py-2 pr-2" scope="col">
                      Invoice
                    </th>
                    <th className="py-2 pr-2" scope="col">
                      Customer
                    </th>
                    <th className="py-2 pr-2" scope="col">
                      Date
                    </th>
                    <th className="py-2 pr-2" scope="col">
                      Status
                    </th>
                    <th className="py-2 text-right" scope="col">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map(({ document, amount, paymentStatus: status }) => (
                    <tr key={document.id} className="border-t border-border">
                      <td className="py-3 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Include invoice ${document.number}`}
                          checked={selectedIds === null || selectedIds.includes(document.id)}
                          onChange={(event) => toggleInvoice(document.id, event.target.checked)}
                          className="size-4 accent-primary"
                        />
                      </td>
                      <td className="py-3 pr-2">
                        <span className="block font-medium">{document.number}</span>
                        <span className="text-xs text-muted-foreground">
                          {document.poNumber || "No PO"}
                        </span>
                      </td>
                      <td className="max-w-40 truncate py-3 pr-2">{document.customer.name}</td>
                      <td className="py-3 pr-2 whitespace-nowrap">
                        {formatShortDate(document.date)}
                      </td>
                      <td className="py-3 pr-2 capitalize">
                        {status === "unrecorded" ? "Not tracked" : status}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {formatMoney(amount, settings.data?.currency ?? "")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">
              No invoices match the selected date and payment status.
            </p>
          )}

          <div className="flex items-center justify-between border-t border-border pt-4">
            <span className="font-semibold">Selected total</span>
            <span className="text-lg font-bold text-primary">
              {formatMoney(total, settings.data?.currency ?? "")}
            </span>
          </div>
        </section>
      </div>

      <section className="min-w-0 rounded-md border border-border bg-card shadow-card xl:sticky xl:top-4">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
            Live Preview
          </h2>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openPdf}
              disabled={pdfDisabled}
            >
              <ExternalLink /> Open
            </Button>
            <Button type="button" size="sm" onClick={downloadPdf} disabled={pdfDisabled}>
              {pdfBusy ? <Loader2 className="animate-spin" /> : <Download />} Download PDF
            </Button>
          </div>
        </header>
        <div className="max-h-[calc(100vh-10rem)] overflow-y-auto bg-muted p-2">
          {settings.data ? (
            <div
              ref={previewFrameRef}
              className="overflow-hidden shadow-card"
              style={{ height: previewHeight * previewScale }}
            >
              <div
                style={{
                  width: PAGE_WIDTH,
                  transform: `scale(${previewScale})`,
                  transformOrigin: "top left",
                }}
              >
                <div ref={pageRef} className="doc" data-testid="statement-page">
                  <StatementOfAccountTemplate
                    invoices={visibleInvoices}
                    settings={settings.data}
                    statementDate={statementDate}
                    currency={settings.data.currency}
                    clientDetails={clientDetails}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-sm bg-background p-6 text-center text-sm text-muted-foreground">
              Loading statement preview…
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
