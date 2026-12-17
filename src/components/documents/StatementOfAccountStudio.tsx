import { Download, ExternalLink, FileText, Loader2, Plus, Trash2, Upload } from "lucide-react";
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
  manualEntryToStatementInvoice,
  buildStatementTemplateWorkbook,
  parseStatementWorkbook,
  totalStatementInvoices,
  type ManualStatementEntry,
  type StatementPaymentFilter,
} from "@/services/statement-of-account";
import {
  downloadBlob,
  fitDocumentToOnePage,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  renderDocumentPdf,
} from "@/services/pdf/generate";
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
  const [paymentStatus, setPaymentStatus] = useState<StatementPaymentFilter>("unpaid");
  const [entryMode, setEntryMode] = useState<"saved" | "local">("saved");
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
  const [manualEntries, setManualEntries] = useState<ManualStatementEntry[]>([]);
  const [manualDate, setManualDate] = useState(todayIso);
  const [manualInvoice, setManualInvoice] = useState("");
  const [manualPo, setManualPo] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const importInputRef = useRef<HTMLInputElement>(null);
  const [fitOnePage, setFitOnePage] = useState(false);

  const statementInvoices = useMemo(() => {
    const saved = getStatementInvoices(documents.data ?? [], records.data ?? []);
    const local = manualEntries.map(manualEntryToStatementInvoice);
    return [...saved, ...local].sort(
      (a, b) =>
        b.document.date.localeCompare(a.document.date) ||
        a.document.number.localeCompare(b.document.number),
    );
  }, [documents.data, records.data, manualEntries]);
  const filteredInvoices = useMemo(
    () => {
      const source =
        entryMode === "local"
          ? statementInvoices.filter(({ document }) => document.id.startsWith("manual-"))
          : statementInvoices.filter(({ document }) => !document.id.startsWith("manual-"));
      return filterStatementInvoices(source, {
        fromDate,
        toDate,
        paymentStatus: entryMode === "local" ? "all" : paymentStatus,
      });
    },
    [statementInvoices, fromDate, toDate, paymentStatus, entryMode],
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
      if (fitOnePage) fitDocumentToOnePage(page);
      setPreviewScale(Math.min(1, frame.clientWidth / PAGE_WIDTH));
      setPreviewHeight(page.offsetHeight);
    };
    if (!fitOnePage) {
      const body = page.querySelector<HTMLElement>(".doc-body");
      if (body) {
        body.style.removeProperty("zoom");
        body.style.removeProperty("width");
      }
      page.style.removeProperty("--doc-fit-scale");
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(page);
    return () => observer.disconnect();
  }, [visibleInvoices.length, settings.data, statementDate, fitOnePage]);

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

  const addManualEntry = () => {
    const amount = Number(manualAmount.replace(/,/g, ""));
    if (!manualDate) {
      toast.error("Invoice date is required.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a valid invoice amount.");
      return;
    }
    setManualEntries((current) => [
      ...current,
      {
        id: `manual-${crypto.randomUUID()}`,
        invoiceDate: manualDate,
        invoiceNumber: manualInvoice.trim(),
        poNumber: manualPo.trim(),
        amount,
      },
    ]);
    setManualInvoice("");
    setManualPo("");
    setManualAmount("");
  };

  const downloadTemplate = async () => {
    try {
      downloadBlob(await buildStatementTemplateWorkbook(), "soa-entries-template.xlsx");
      toast.success("SOA entry template downloaded.");
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "The template could not be downloaded.");
    }
  };

  const importSheet = async (file: File | undefined) => {
    if (!file) return;
    try {
      const entries = await parseStatementWorkbook(file);
      if (!entries.length) {
        toast.error("No valid rows found. Use the template columns: Invoice Date, Invoice No., PO Number, Amount.");
        return;
      }
      setManualEntries((current) => [...current, ...entries]);
      toast.success(`${entries.length} local SOA ${entries.length === 1 ? "entry" : "entries"} imported.`);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "The sheet could not be imported.");
    } finally {
      if (importInputRef.current) importInputRef.current.value = "";
    }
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
              <Label htmlFor="statement-status">Invoice source / payment status</Label>
              <select
                id="statement-status"
                value={entryMode === "local" ? "local" : paymentStatus}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "local") {
                    setEntryMode("local");
                  } else {
                    setEntryMode("saved");
                    setPaymentStatus(value as StatementPaymentFilter);
                  }
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
                <option value="processing">Processing</option>
                <option value="local">Add locally</option>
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

        <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-card">
          <header className="border-b border-border pb-3">
            <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
              Page Settings
            </h2>
          </header>
          <div className="space-y-2">
            <Label htmlFor="statement-page-layout">Page layout</Label>
            <select
              id="statement-page-layout"
              value={fitOnePage ? "one-page" : "automatic"}
              onChange={(event) => setFitOnePage(event.target.value === "one-page")}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="automatic">Automatic (current behavior)</option>
              <option value="one-page">Fit to 1 page</option>
            </select>
            <p className="text-xs text-muted-foreground">
              Fit to 1 page scales the statement content to stay on one A4 page.
            </p>
          </div>
        </section>

        <section className="space-y-5 rounded-md border border-border bg-card p-5 shadow-card">
          <header className="border-b border-border pb-3">
            <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
              Local SOA Entries
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Add invoice rows manually or import them from an Excel/CSV sheet. These entries are not saved as tax invoices.
            </p>
          </header>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="manual-soa-date">Invoice date</Label>
              <Input
                id="manual-soa-date"
                type="date"
                value={manualDate}
                onChange={(event) => setManualDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-soa-number">Invoice no. (optional)</Label>
              <Input
                id="manual-soa-number"
                value={manualInvoice}
                onChange={(event) => setManualInvoice(event.target.value)}
                placeholder="INV-001"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-soa-po">PO number (optional)</Label>
              <Input
                id="manual-soa-po"
                value={manualPo}
                onChange={(event) => setManualPo(event.target.value)}
                placeholder="PO-001"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-soa-amount">Amount ({settings.data?.currency ?? "AED"})</Label>
              <Input
                id="manual-soa-amount"
                type="number"
                min="0"
                step="0.01"
                value={manualAmount}
                onChange={(event) => setManualAmount(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={addManualEntry}>
              <Plus /> Add entry
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
              <Download /> Download sheet template
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => importInputRef.current?.click()}>
              <Upload /> Import sheet
            </Button>
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(event) => void importSheet(event.target.files?.[0])}
            />
          </div>

          {manualEntries.length > 0 && (
            <div className="max-h-52 overflow-auto rounded-md border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Invoice No.</th>
                    <th className="px-3 py-2">PO Number</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="w-10 py-2"><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {manualEntries.map((entry) => (
                    <tr key={entry.id} className="border-t border-border">
                      <td className="px-3 py-2 whitespace-nowrap">{formatShortDate(entry.invoiceDate)}</td>
                      <td className="px-3 py-2">{entry.invoiceNumber || "—"}</td>
                      <td className="px-3 py-2">{entry.poNumber || "—"}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {formatMoney(entry.amount, settings.data?.currency ?? "")}
                      </td>
                      <td className="py-2 pr-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${entry.invoiceNumber || "local"} entry`}
                          onClick={() => setManualEntries((current) => current.filter((item) => item.id !== entry.id))}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
          ) : (
            entryMode === "local"
              ? manualEntries.length === 0
              : statementInvoices.every(({ document }) => document.id.startsWith("manual-"))
          ) ? (
            <p className="rounded-md bg-muted p-4 text-sm text-muted-foreground">
              {entryMode === "local"
                ? "No local SOA entries have been added."
                : "No saved tax invoices or Profit & Loss invoice records were found."}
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
                <div
                  ref={pageRef}
                  className={`doc${fitOnePage ? " doc--fit-one-page" : ""}`}
                  data-testid="statement-page"
                >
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
