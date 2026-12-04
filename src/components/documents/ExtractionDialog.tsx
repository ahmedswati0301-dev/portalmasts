import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { formatLongDate, formatNumber } from "@/services/calc";
import {
  countFound,
  extractFromFile,
  type ExtractedFields,
  type ExtractionProgress,
  type ExtractionResult,
} from "@/services/extraction";
import type { CompanySettings, DocType } from "@/types";

interface Props {
  file: File | null;
  type: DocType;
  settings: CompanySettings;
  onApply: (fields: ExtractedFields) => void;
  onClose: () => void;
}

type State =
  | { status: "running"; progress: ExtractionProgress }
  | { status: "error"; message: string }
  | { status: "done"; result: ExtractionResult };

export function ExtractionDialog({ file, type, settings, onApply, onClose }: Props) {
  const [state, setState] = useState<State>({
    status: "running",
    progress: { stage: "Opening the file", progress: 0 },
  });

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    setState({ status: "running", progress: { stage: "Opening the file", progress: 0 } });
    const own = {
      name: settings.name,
      trn: settings.trn,
      email: settings.email,
      phone: settings.phone,
    };
    extractFromFile(file, own, type, (progress) => {
      if (!cancelled) setState({ status: "running", progress });
    })
      .then((result) => {
        if (!cancelled) setState({ status: "done", result });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error ? error.message : "The file could not be read. Try another file.";
        setState({ status: "error", message });
      });
    return () => {
      cancelled = true;
    };
    // Company details are only used to tell the customer apart; a new file is what restarts the read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, type]);

  const fields = state.status === "done" ? state.result.fields : null;
  const rows: Array<[string, string]> = fields
    ? (
        [
          ["Document number", fields.number],
          ["Date", fields.date ? formatLongDate(fields.date) : ""],
          ["Due date", fields.dueDate ? formatLongDate(fields.dueDate) : ""],
          ["PO number", fields.poNumber],
          ["Reference", fields.reference],
          ["Customer name", fields.customerName],
          ["Customer address", fields.customerAddress],
          ["Customer TRN", fields.customerTrn],
          [
            "Contact",
            [fields.customerAttention, fields.customerPhone, fields.customerEmail]
              .filter(Boolean)
              .join(" · "),
          ],
          ["Delivery location", fields.deliveryLocation],
          ["Payment terms", fields.paymentTerms],
          ["Validity", fields.validity],
          ["Total on document", fields.total ? formatNumber(fields.total) : ""],
          ["Subtotal", fields.subtotal ? formatNumber(fields.subtotal) : ""],
          ["VAT", fields.vat ? formatNumber(fields.vat) : ""],
          ["VAT rate", fields.vatPercent ? `${formatNumber(fields.vatPercent)}%` : ""],
          ["Discount", fields.discount ? formatNumber(fields.discount) : ""],
        ] satisfies Array<[string, string]>
      ).filter(([, value]) => value)
    : [];

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display uppercase text-navy">
            Import data from image or PDF
          </DialogTitle>
          <DialogDescription>{file?.name}</DialogDescription>
        </DialogHeader>

        {state.status === "running" && (
          <div className="space-y-3 py-4" role="status" aria-live="polite">
            <p className="text-sm font-medium">{state.progress.stage}…</p>
            <Progress value={Math.round(state.progress.progress * 100)} />
            <p className="text-xs text-muted-foreground">
              The file is read on this device and is not uploaded anywhere. Scans and photos take
              longer than text PDFs.
            </p>
          </div>
        )}

        {state.status === "error" && (
          <p
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {state.message}
          </p>
        )}

        {state.status === "done" && fields && (
          <div className="space-y-4">
            <p className="flex items-start gap-2 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              <span>
                {countFound(fields) > 0
                  ? `Found ${rows.length} detail${rows.length === 1 ? "" : "s"} and ${fields.items.length} item${fields.items.length === 1 ? "" : "s"}${state.result.usedOcr ? " by reading the scan" : ""}. Check them, then apply — you can still edit everything in the form before saving.`
                  : "Text extracted. No matching fields found. You can enter the details manually."}
              </span>
            </p>
            {rows.length > 0 && (
              <dl className="grid grid-cols-[150px_1fr] gap-x-3 gap-y-1.5 rounded-md border border-border p-3 text-sm">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="min-w-0 font-medium break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {fields.items.length > 0 && (
              <div className="app-table-scroll overflow-x-auto rounded-md border border-border">
                <table className="w-full text-sm" data-testid="extracted-items">
                  <thead className="bg-navy text-left text-navy-foreground">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Code</th>
                      <th className="px-2 py-1.5 font-semibold">Description</th>
                      <th className="px-2 py-1.5 text-right font-semibold">Qty</th>
                      <th className="px-2 py-1.5 font-semibold">UOM</th>
                      <th className="px-2 py-1.5 text-right font-semibold">Unit price</th>
                      <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.items.map((item, index) => (
                      <tr key={index} className="border-t border-border align-top">
                        <td className="px-2 py-1.5">{item.code}</td>
                        <td className="px-2 py-1.5">{item.description}</td>
                        <td className="px-2 py-1.5 text-right">{item.qty}</td>
                        <td className="px-2 py-1.5">{item.uom}</td>
                        <td className="px-2 py-1.5 text-right">
                          {item.unitPrice ? formatNumber(item.unitPrice) : ""}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          {item.amount ? formatNumber(item.amount) : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <details
              open={countFound(fields) === 0}
              className="rounded-md border border-border text-sm"
            >
              <summary className="cursor-pointer px-3 py-2 font-medium">
                Show all the text that was read
              </summary>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap border-t border-border bg-muted p-3 text-xs">
                {state.result.text}
              </pre>
            </details>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {state.status === "error" ? "Close" : "Cancel"}
          </Button>
          {fields && (
            <Button
              type="button"
              onClick={() => (countFound(fields) > 0 ? onApply(fields) : onClose())}
            >
              {countFound(fields) > 0 ? "Apply to form" : "Continue"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
