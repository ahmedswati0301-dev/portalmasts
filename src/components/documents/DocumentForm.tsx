import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, SectionCard } from "@/components/common/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { documentTotals, formatMoney, formatNumber, lineAmount, round2 } from "@/services/calc";
import type { DocumentTemplateStyle } from "./templates/parts";
import {
  documentNumberPrefix,
  documentSerial,
  formatDocumentNumber,
  isDocumentNumberForDate,
  nextDocumentNumber,
} from "@/services/document-numbering";
import { blankItem } from "@/services/documents";
import type { DocumentRecord, LineItem, Party } from "@/types";

const NUMBER_LABEL = {
  quotation: "Quote No.",
  delivery_note: "Delivery Note No.",
  tax_invoice: "Invoice No.",
} as const;
const CUSTOMER_TITLE = {
  quotation: "Quotation To",
  delivery_note: "Customer",
  tax_invoice: "Client (Bill To)",
} as const;
const NOTES_TITLE = {
  quotation: "Terms & Conditions",
  delivery_note: "Additional Instructions",
  tax_invoice: "Terms & Conditions",
} as const;

const toNumber = (value: string) => (value === "" ? 0 : Number(value) || 0);

interface Props {
  doc: DocumentRecord;
  isSaved: boolean;
  saveUnavailable?: boolean;
  fitOnePage: boolean;
  template: DocumentTemplateStyle;
  existingNumbers?: string[];
  onChange: (patch: Partial<DocumentRecord>) => void;
  onFitOnePageChange: (fit: boolean) => void;
  onTemplateChange: (template: DocumentTemplateStyle) => void;
  onManualSerialChange?: () => void;
}

export function DocumentForm({
  doc,
  isSaved,
  saveUnavailable = false,
  fitOnePage,
  template,
  existingNumbers = [],
  onChange,
  onFitOnePageChange,
  onTemplateChange,
  onManualSerialChange,
}: Props) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [marginPercent, setMarginPercent] = useState("");
  const [marginItemIds, setMarginItemIds] = useState<Set<string>>(() => new Set());
  const [serialFocused, setSerialFocused] = useState(false);
  const [serialDraft, setSerialDraft] = useState(() => {
    const serial = documentSerial(doc.number);
    return serial === null ? "" : String(serial).padStart(5, "0");
  });
  const priced = doc.type !== "delivery_note";
  const isInvoice = doc.type === "tax_invoice";
  const totals = documentTotals(doc);
  const completeCosts = doc.items.every(
    (item) => item.unitCost !== null && item.unitCost !== undefined,
  );
  const enteredCost = doc.items.some(
    (item) => item.unitCost !== null && item.unitCost !== undefined,
  );
  const invoiceCost = completeCosts
    ? doc.items.reduce((sum, item) => sum + item.qty * (item.unitCost ?? 0), 0)
    : doc.costBeforeVat > 0
      ? doc.costBeforeVat
      : enteredCost
        ? doc.items.reduce((sum, item) => sum + item.qty * (item.unitCost ?? 0), 0)
        : doc.costBeforeVat;
  const setCustomer = (patch: Partial<Party>) =>
    onChange({ customer: { ...doc.customer, ...patch } });
  const setItem = (id: string, patch: Partial<LineItem>) =>
    onChange({ items: doc.items.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
  const applyMargin = () => {
    const percent = Number(marginPercent);
    if (!marginPercent.trim() || !Number.isFinite(percent) || percent < 0) {
      toast.error("Enter a valid margin percentage of 0 or more.");
      return;
    }
    if (marginItemIds.size === 0) {
      toast.error("Select at least one item to apply the margin.");
      return;
    }
    onChange({
      items: doc.items.map((item) =>
        marginItemIds.has(item.id)
          ? { ...item, unitPrice: round2(item.unitPrice * (1 + percent / 100)) }
          : item,
      ),
    });
    toast.success(`Margin applied to ${marginItemIds.size} item(s).`);
  };
  const currentSerial = documentSerial(doc.number);
  const numberMatchesDate = isDocumentNumberForDate(doc.type, doc.date, doc.number);
  const suggestedNumber = (() => {
    try {
      return nextDocumentNumber(doc.type, doc.date, existingNumbers);
    } catch {
      return null;
    }
  })();
  const duplicateNumber = existingNumbers.some(
    (number) => number.trim().toLowerCase() === doc.number.trim().toLowerCase(),
  );

  useEffect(() => {
    const serial = documentSerial(doc.number);
    setSerialDraft(serial === null ? "" : String(serial).padStart(5, "0"));
  }, [doc.id, doc.updatedAt]);

  useEffect(() => {
    setMarginPercent("");
    setMarginItemIds(new Set());
  }, [doc.id, doc.type]);

  const changeSerial = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 5);
    setSerialDraft(digits);
    if (digits.length === 5 && Number(digits) > 0) {
      onChange({ number: formatDocumentNumber(doc.type, doc.date, digits) });
      onManualSerialChange?.();
    }
  };

  const commitSerial = () => {
    if (!serialDraft || Number(serialDraft) < 1) {
      setSerialDraft(currentSerial === null ? "" : String(currentSerial).padStart(5, "0"));
      return;
    }
    if (Number(serialDraft) === currentSerial) {
      setSerialDraft(String(currentSerial).padStart(5, "0"));
      return;
    }
    try {
      const number = formatDocumentNumber(doc.type, doc.date, serialDraft);
      setSerialDraft(String(Number(serialDraft)).padStart(5, "0"));
      if (number !== doc.number) {
        onChange({ number });
        onManualSerialChange?.();
      }
    } catch {
      setSerialDraft(currentSerial === null ? "" : String(currentSerial).padStart(5, "0"));
    }
  };

  return (
    <div className="space-y-5">
      <SectionCard title="Document">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={NUMBER_LABEL[doc.type]}
            htmlFor="doc-number"
            hint={
              saveUnavailable
                ? "Temporary number — verify it before issuing the PDF."
                : "The format is fixed; only the five serial digits can be edited."
            }
          >
            <div className="relative">
              {serialFocused && suggestedNumber && (
                <div className="absolute bottom-full left-0 z-20 mb-2 max-w-full">
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onChange({ number: suggestedNumber });
                      setSerialDraft(String(documentSerial(suggestedNumber) ?? "").padStart(5, "0"));
                    }}
                    className="inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-lg border border-primary/25 bg-background px-3 py-2 text-xs shadow-lg text-primary hover:bg-primary/5"
                  >
                    <span className="text-muted-foreground">Suggested</span>
                    <span className="truncate font-mono font-semibold">{suggestedNumber}</span>
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="shrink-0 rounded-md border border-input bg-muted px-2 py-2 font-mono text-xs text-muted-foreground">
                  {documentNumberPrefix(doc.type, doc.date)}
                </span>
                <Input
                  id="doc-number"
                  aria-label={`${NUMBER_LABEL[doc.type]} serial digits`}
                  inputMode="numeric"
                  maxLength={5}
                  value={serialDraft}
                  onFocus={() => setSerialFocused(true)}
                  onChange={(e) => {
                    setSerialFocused(true);
                    changeSerial(e.target.value);
                  }}
                  onBlur={() => {
                    commitSerial();
                    setSerialFocused(false);
                  }}
                  className="font-mono"
                />
              </div>
            </div>
            {duplicateNumber && (
              <p role="alert" className="mt-2 text-xs font-medium text-destructive">
                This number is already used. Choose another serial number.
              </p>
            )}
            {!numberMatchesDate && isSaved && (
              <p className="mt-1 text-xs text-muted-foreground">
                Saved historical number: {doc.number}. It is preserved until its date or serial is
                changed.
              </p>
            )}
          </Field>
          <Field label="Date" htmlFor="doc-date">
            <Input
              id="doc-date"
              type="date"
              value={doc.date}
              onChange={(e) => onChange({ date: e.target.value })}
            />
          </Field>
          {isInvoice && (
            <>
              <Field label="Due date" htmlFor="doc-due-date">
                <Input
                  id="doc-due-date"
                  type="date"
                  value={doc.dueDate ?? ""}
                  onChange={(e) => onChange({ dueDate: e.target.value })}
                />
              </Field>
              <Field label="Invoice status" htmlFor="doc-status">
                <Select
                  value={doc.status ?? "finalized"}
                  onValueChange={(value) => {
                    if (value === "draft" || value === "finalized" || value === "cancelled") {
                      if (value === "cancelled" && doc.status !== "cancelled")
                        setConfirmCancel(true);
                      else onChange({ status: value });
                    }
                  }}
                >
                  <SelectTrigger id="doc-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="finalized">Finalized</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </>
          )}
          <Field label="PO Number" htmlFor="doc-po">
            <Input
              id="doc-po"
              value={doc.poNumber}
              maxLength={100}
              onChange={(e) => onChange({ poNumber: e.target.value })}
            />
          </Field>
          <Field label="Reference" htmlFor="doc-reference">
            <Input
              id="doc-reference"
              value={doc.reference}
              maxLength={100}
              onChange={(e) => onChange({ reference: e.target.value })}
            />
          </Field>
          {priced && (
            <Field
              label="Payment terms"
              htmlFor="doc-payment"
              className={doc.type === "tax_invoice" ? "sm:col-span-2" : undefined}
            >
              <Input
                id="doc-payment"
                value={doc.paymentTerms}
                maxLength={300}
                onChange={(e) => onChange({ paymentTerms: e.target.value })}
              />
            </Field>
          )}
          {doc.type === "quotation" && (
            <Field label="Validity" htmlFor="doc-validity">
              <Input
                id="doc-validity"
                value={doc.validity}
                maxLength={100}
                onChange={(e) => onChange({ validity: e.target.value })}
              />
            </Field>
          )}
        </div>
      </SectionCard>

      <SectionCard title={CUSTOMER_TITLE[doc.type]}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" htmlFor="cust-name" className="sm:col-span-2">
            <Input
              id="cust-name"
              value={doc.customer.name}
              maxLength={300}
              onChange={(e) => setCustomer({ name: e.target.value })}
            />
          </Field>
          <Field label="Address" htmlFor="cust-address" className="sm:col-span-2">
            <Textarea
              id="cust-address"
              rows={2}
              value={doc.customer.address}
              maxLength={500}
              onChange={(e) => setCustomer({ address: e.target.value })}
            />
          </Field>
          <Field label="Contact / Attention" htmlFor="cust-attention">
            <Input
              id="cust-attention"
              value={doc.customer.attention}
              maxLength={200}
              onChange={(e) => setCustomer({ attention: e.target.value })}
            />
          </Field>
          <Field label="Customer TRN" htmlFor="cust-trn">
            <Input
              id="cust-trn"
              value={doc.customer.trn}
              maxLength={40}
              onChange={(e) => setCustomer({ trn: e.target.value })}
            />
          </Field>
          <Field label="Phone" htmlFor="cust-phone">
            <Input
              id="cust-phone"
              value={doc.customer.phone}
              maxLength={60}
              onChange={(e) => setCustomer({ phone: e.target.value })}
            />
          </Field>
          <Field label="Email" htmlFor="cust-email">
            <Input
              id="cust-email"
              type="email"
              value={doc.customer.email}
              maxLength={255}
              onChange={(e) => setCustomer({ email: e.target.value })}
            />
          </Field>
          {doc.type === "delivery_note" && (
            <Field label="Delivery location" htmlFor="doc-location" className="sm:col-span-2">
              <Textarea
                id="doc-location"
                rows={2}
                value={doc.deliveryLocation}
                maxLength={500}
                onChange={(e) => onChange({ deliveryLocation: e.target.value })}
              />
            </Field>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Page settings">
        <Field label="Document template" htmlFor="doc-template">
          <Select
            value={template}
            onValueChange={(value) => {
              if (value === "default" || value === "premium" || value === "premium-corporate") {
                onTemplateChange(value);
              }
            }}
          >
            <SelectTrigger id="doc-template">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Template 1 (Default)</SelectItem>
              <SelectItem value="premium">Template 2 (Premium Corporate)</SelectItem>
              <SelectItem value="premium-corporate">Template 3 (Premium Corporate)</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="Page layout"
          htmlFor="doc-page-layout"
          hint="Fit to 1 page scales the document content to stay on one A4 page."
        >
          <Select
            value={fitOnePage ? "one-page" : "automatic"}
            onValueChange={(value) => onFitOnePageChange(value === "one-page")}
          >
            <SelectTrigger id="doc-page-layout">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="automatic">Automatic (current behavior)</SelectItem>
              <SelectItem value="one-page">Fit to 1 page</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </SectionCard>

      <SectionCard
        title="Items"
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange({ items: [...doc.items, blankItem()] })}
          >
            <Plus /> Add item
          </Button>
        }
      >
        {doc.type === "quotation" && (
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4 rounded-md border border-border bg-muted/40 p-3.5">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-navy">Quotation item margin</p>
              <p className="text-xs text-muted-foreground">
                Add a percentage to the current unit price of selected items.
              </p>
              <label className="inline-flex items-center gap-2 text-sm">
                <Checkbox
                  aria-label="Select all items for margin"
                  checked={
                    doc.items.length > 0 && doc.items.every((item) => marginItemIds.has(item.id))
                      ? true
                      : doc.items.some((item) => marginItemIds.has(item.id))
                        ? "indeterminate"
                        : false
                  }
                  onCheckedChange={(checked) =>
                    setMarginItemIds(
                      checked ? new Set(doc.items.map((item) => item.id)) : new Set(),
                    )
                  }
                />
                Select all items
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Margin %" htmlFor="quotation-margin-percent">
                <Input
                  id="quotation-margin-percent"
                  className="w-32 bg-card"
                  type="number"
                  min={0}
                  step="any"
                  value={marginPercent}
                  onChange={(event) => setMarginPercent(event.target.value)}
                />
              </Field>
              <Button
                type="button"
                variant="outline"
                disabled={marginItemIds.size === 0}
                onClick={applyMargin}
              >
                Apply margin to selected
              </Button>
            </div>
          </div>
        )}
        <div className="space-y-4">
          {doc.items.map((item, index) => (
            <fieldset
              key={item.id}
              className="rounded-md border border-border bg-muted/40 p-3.5"
              aria-label={`Item ${index + 1}`}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <legend className="font-display text-sm font-semibold uppercase text-navy">
                  Item {index + 1}
                </legend>
                <div className="flex items-center gap-2">
                  {doc.type === "quotation" && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Checkbox
                        aria-label={`Select item ${index + 1} for margin`}
                        checked={marginItemIds.has(item.id)}
                        onCheckedChange={(checked) =>
                          setMarginItemIds((selected) => {
                            const next = new Set(selected);
                            if (checked) next.add(item.id);
                            else next.delete(item.id);
                            return next;
                          })
                        }
                      />
                      Apply margin
                    </label>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-destructive hover:text-destructive"
                    disabled={doc.items.length === 1}
                    onClick={() => {
                      setMarginItemIds((selected) => {
                        const next = new Set(selected);
                        next.delete(item.id);
                        return next;
                      });
                      onChange({ items: doc.items.filter((i) => i.id !== item.id) });
                    }}
                  >
                    <Trash2 /> Remove
                  </Button>
                </div>
              </div>
              <Field label="Description" htmlFor={`item-desc-${item.id}`}>
                <Textarea
                  id={`item-desc-${item.id}`}
                  rows={2}
                  className="bg-card"
                  value={item.description}
                  maxLength={2000}
                  onChange={(e) => setItem(item.id, { description: e.target.value })}
                />
              </Field>
              <div
                className={`mt-3 grid grid-cols-2 gap-3 ${priced ? (isInvoice ? "sm:grid-cols-6" : "sm:grid-cols-5") : "sm:grid-cols-3"}`}
              >
                <Field label="Item code" htmlFor={`item-code-${item.id}`}>
                  <Input
                    id={`item-code-${item.id}`}
                    className="bg-card"
                    value={item.code}
                    maxLength={100}
                    onChange={(e) => setItem(item.id, { code: e.target.value })}
                  />
                </Field>
                <Field label="Qty" htmlFor={`item-qty-${item.id}`}>
                  <Input
                    id={`item-qty-${item.id}`}
                    className="bg-card"
                    type="number"
                    min={0}
                    step="any"
                    value={item.qty}
                    onChange={(e) => setItem(item.id, { qty: toNumber(e.target.value) })}
                  />
                </Field>
                <Field label="UOM" htmlFor={`item-uom-${item.id}`}>
                  <Input
                    id={`item-uom-${item.id}`}
                    className="bg-card"
                    value={item.uom}
                    maxLength={20}
                    onChange={(e) => setItem(item.id, { uom: e.target.value })}
                  />
                </Field>
                {priced && (
                  <Field label={`Unit price (${doc.currency})`} htmlFor={`item-price-${item.id}`}>
                    <Input
                      id={`item-price-${item.id}`}
                      className="bg-card"
                      type="number"
                      min={0}
                      step="any"
                      value={item.unitPrice}
                      onChange={(e) => setItem(item.id, { unitPrice: toNumber(e.target.value) })}
                    />
                  </Field>
                )}
                {isInvoice && (
                  <Field
                    label={`Cost price (${doc.currency})`}
                    htmlFor={`item-cost-${item.id}`}
                    hint="Optional; internal only and never printed."
                  >
                    <Input
                      id={`item-cost-${item.id}`}
                      className="bg-card"
                      type="number"
                      min={0}
                      step="any"
                      value={item.unitCost ?? ""}
                      onChange={(e) =>
                        setItem(item.id, {
                          unitCost: e.target.value === "" ? null : toNumber(e.target.value),
                        })
                      }
                    />
                  </Field>
                )}
                {priced && (
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-[13px] font-semibold text-muted-foreground">Amount</p>
                    <p
                      className="flex h-9 items-center justify-end rounded-md border border-border bg-secondary px-3 text-sm font-semibold text-navy"
                      data-testid={`item-amount-${index + 1}`}
                    >
                      {formatNumber(lineAmount(item))}
                    </p>
                  </div>
                )}
              </div>
            </fieldset>
          ))}
        </div>

        {priced ? (
          <div className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-[160px_1fr]">
            <Field label="VAT %" htmlFor="doc-vat">
              <Input
                id="doc-vat"
                type="number"
                min={0}
                max={100}
                step="any"
                value={doc.vatPercent}
                onChange={(e) => onChange({ vatPercent: toNumber(e.target.value) })}
              />
            </Field>
            <dl className="ml-auto w-full max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-semibold" data-testid="form-subtotal">
                  {formatMoney(totals.subtotal, doc.currency)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">VAT @ {doc.vatPercent}%</dt>
                <dd className="font-semibold" data-testid="form-vat">
                  {formatMoney(totals.vat, doc.currency)}
                </dd>
              </div>
              <div className="flex justify-between rounded-md bg-navy px-3 py-2 text-navy-foreground">
                <dt className="font-semibold">Grand Total</dt>
                <dd className="font-display text-base font-semibold" data-testid="form-total">
                  {formatMoney(totals.total, doc.currency)}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="mt-5 border-t border-border pt-4 text-right text-sm font-semibold text-navy">
            Total delivery quantity: {totals.totalQty}
          </p>
        )}
      </SectionCard>

      {isInvoice && (
        <SectionCard title="Profit & Loss">
          <p className="text-sm font-semibold text-navy">
            Cost before VAT: {formatMoney(invoiceCost, doc.currency)}
          </p>
          {!completeCosts && (
            <p className="mt-1 text-xs text-muted-foreground">
              {doc.costBeforeVat > 0
                ? "Historical invoice-level cost is retained while item costs are incomplete."
                : "Blank item costs are treated as unknown in item-profitability reports."}{" "}
              Cost prices are optional, internal, and never printed.
            </p>
          )}
        </SectionCard>
      )}

      <SectionCard title={NOTES_TITLE[doc.type]}>
        <Field label="One per line" htmlFor="doc-notes">
          <Textarea
            id="doc-notes"
            rows={5}
            value={doc.notes}
            maxLength={5000}
            onChange={(e) => onChange({ notes: e.target.value })}
          />
        </Field>
      </SectionCard>
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this tax invoice?</AlertDialogTitle>
            <AlertDialogDescription>
              The invoice will be marked cancelled when you save. Cancelled invoices are excluded
              from financial reports.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invoice active</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onChange({ status: "cancelled" });
                toast.success("Cancellation selected. Save the invoice to apply it.");
              }}
            >
              Mark as cancelled
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
