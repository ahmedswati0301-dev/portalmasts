import { AlertTriangle, FileText, ImageUp, Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { storage } from "@/services/storage";
import {
  findSavedPurchaseOrder,
  hashFile,
  PURCHASE_ORDER_ACCEPT,
  PURCHASE_ORDER_MAX_BYTES,
  savePurchaseOrder,
} from "@/services/purchaseOrders";
import type { CompanySettings, DocType, PurchaseOrderData, SavedPurchaseOrder } from "@/types";
import type { ExtractionProgress } from "@/services/extraction/types";

interface Props {
  open: boolean;
  type: DocType;
  settings: CompanySettings;
  onApply: (data: PurchaseOrderData) => void;
  onClose: () => void;
}

type ItemKey = keyof PurchaseOrderData["items"][number];

const BUYER_FIELDS: Array<{ key: "company_name" | "trn"; label: string }> = [
  { key: "company_name", label: "Buyer / customer company" },
  { key: "trn", label: "TRN" },
];

const stringValue = (value: string | null) => value ?? "";
const numberValue = (value: number | null) => (value === null ? "" : String(value));

function parseNumber(value: string): number | null {
  const normalized = value.replace(/,/g, "").trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function ExtractionDialog({ open, type, settings, onApply, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ExtractionProgress | null>(null);
  const [records, setRecords] = useState<SavedPurchaseOrder[]>([]);
  const [review, setReview] = useState<PurchaseOrderData | null>(null);
  const [rawText, setRawText] = useState("");

  useEffect(() => {
    if (!open) return;
    void storage.purchaseOrders
      .list()
      .then(setRecords)
      .catch((caught: unknown) => {
        console.error("Could not load locally saved purchase orders", caught);
        setRecords([]);
      });
  }, [open]);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (next: File | undefined) => {
    setError("");
    setReview(null);
    setRawText("");
    setProgress(null);
    if (!next) return;
    const accepted =
      ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(next.type) ||
      /\.(jpe?g|png|webp|pdf)$/i.test(next.name);
    if (!accepted) {
      setError("Unsupported file type. Choose JPG, PNG, WEBP or PDF.");
      return;
    }
    if (!next.size) {
      setError("The selected file is empty.");
      return;
    }
    if (next.size > PURCHASE_ORDER_MAX_BYTES) {
      setError("That file is larger than 25 MB.");
      return;
    }
    setFile(next);
  };

  const reviewSaved = (record: SavedPurchaseOrder) => {
    setReview(record.data);
    setRawText("");
    setError("");
  };

  const updateBuyer = (key: (typeof BUYER_FIELDS)[number]["key"], value: string) => {
    setReview(
      (current) =>
        current && {
          ...current,
          customer: { ...current.customer, [key]: value || null },
        },
    );
  };

  const updateItem = (index: number, key: ItemKey, value: string) => {
    setReview((current) => {
      if (!current) return current;
      const items = [...current.items];
      const item = items[index];
      if (!item) return current;
      const isNumeric = key === "quantity" || key === "unit_price";
      items[index] = {
        ...item,
        [key]: isNumeric ? parseNumber(value) : value || null,
      };
      return { ...current, items };
    });
  };

  const extract = async () => {
    if (!file || busy.current) return;
    busy.current = true;
    setRunning(true);
    setError("");
    setProgress({ stage: "Opening the file", progress: 0 });
    try {
      const { extractFromFile } = await import("@/services/extraction");
      const { parsePurchaseOrderText } = await import("@/services/purchaseOrderExtraction");
      const extracted = await extractFromFile(
        file,
        {
          name: settings.name,
          trn: settings.trn,
          email: settings.email,
          phone: settings.phone,
        },
        type,
        setProgress,
      );
      const data = parsePurchaseOrderText(
        extracted.text,
        {
          name: settings.name,
          trn: settings.trn,
          email: settings.email,
          phone: settings.phone,
        },
        type,
        extracted.pageCount,
        extracted.lines,
      );
      const hasData = Boolean(
        data.po_number || data.customer.company_name || data.customer.trn || data.items.length,
      );
      if (!hasData) {
        throw new Error("No purchase order details were recognized. Try a clearer image or PDF.");
      }

      setRawText(extracted.text);
      setReview(data);
      try {
        const fileHash = await hashFile(file);
        const existing = await findSavedPurchaseOrder(fileHash);
        if (!existing) {
          const saved = await savePurchaseOrder({
            model: "local-ocr",
            source: {
              file_name: file.name,
              file_type: file.type,
              file_size: file.size,
              file_hash: fileHash,
            },
            data,
          });
          setRecords((current) => [saved, ...current]);
        }
      } catch (caught) {
        console.error("Could not save locally extracted purchase order details", caught);
        toast.warning("Extraction is ready, but this PO could not be added to saved PO data.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be extracted.");
    } finally {
      busy.current = false;
      setRunning(false);
    }
  };

  const apply = () => {
    if (!review) return;
    onApply(review);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !running) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1rem)] overflow-y-auto p-4 sm:max-w-4xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="font-display uppercase text-navy">Extract PO details</DialogTitle>
          <DialogDescription>
            Files are read locally in your browser and are not sent to an external service.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={input}
          type="file"
          accept={PURCHASE_ORDER_ACCEPT}
          className="hidden"
          data-testid="scan-input"
          onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {!review && !file && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              choose(event.dataTransfer.files?.[0]);
            }}
            className="flex min-h-40 w-full cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed border-border bg-muted/30 p-6 text-center hover:border-primary"
          >
            <ImageUp className="mb-3 size-8 text-muted-foreground" />
            <span className="font-medium">Drop a JPG, PNG, WEBP or PDF here</span>
            <span className="mt-1 text-xs text-muted-foreground">Maximum file size: 25 MB</span>
          </button>
        )}

        {file && !review && (
          <div className="space-y-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-md border border-border p-3">
              {preview ? (
                <img
                  src={preview}
                  alt="Purchase order preview"
                  className="size-16 rounded object-cover"
                />
              ) : (
                <FileText className="size-10 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {file.type || "Unknown type"} · {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => input.current?.click()}
              >
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove file"
                onClick={() => {
                  setFile(null);
                  setReview(null);
                }}
              >
                <Trash2 />
              </Button>
            </div>
            {preview && (
              <img
                src={preview}
                alt="Selected purchase order"
                className="max-h-56 w-full rounded-md border border-border object-contain"
              />
            )}
          </div>
        )}

        {running && (
          <div className="space-y-2" role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" />
              <span>{progress?.stage || "Extracting PO…"}</span>
              {progress && (
                <span className="ml-auto tabular-nums">{Math.round(progress.progress * 100)}%</span>
              )}
            </div>
            <progress
              className="h-2 w-full accent-primary"
              max={1}
              value={progress?.progress ?? 0}
            />
          </div>
        )}

        {review && (
          <div className="space-y-5">
            <div
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
              role="note"
            >
              Check OCR results against the original PO, especially characters that can look alike
              such as O/0 and I/1.
            </div>

            <section className="space-y-3">
              <h3 className="font-semibold">Buyer / customer</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {BUYER_FIELDS.map(({ key, label }) => (
                  <label key={key} className="space-y-1 text-sm">
                    <span className="font-medium">{label}</span>
                    <Input
                      value={stringValue(review.customer[key])}
                      onChange={(event) => updateBuyer(key, event.target.value)}
                    />
                  </label>
                ))}
              </div>
            </section>

            <label className="block space-y-1 text-sm">
              <span className="font-semibold">PO / LPO number</span>
              <Input
                value={stringValue(review.po_number)}
                onChange={(event) =>
                  setReview(
                    (current) => current && { ...current, po_number: event.target.value || null },
                  )
                }
              />
            </label>

            <section className="space-y-3">
              <h3 className="font-semibold">Product rows</h3>
              {review.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No product rows were recognized. Existing document items will be kept.
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Applying these recognized rows replaces the current document item list.
                  </p>
                  <div className="space-y-3">
                    {review.items.map((item, index) => (
                      <div
                        key={`${index}-${item.item_code ?? ""}`}
                        className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[minmax(0,2fr)_minmax(5rem,0.65fr)_minmax(5rem,0.65fr)_minmax(6rem,0.8fr)_auto]"
                      >
                        <label className="space-y-1 text-sm sm:col-span-1">
                          <span className="font-medium">Description</span>
                          <Input
                            value={stringValue(item.description)}
                            onChange={(event) =>
                              updateItem(index, "description", event.target.value)
                            }
                          />
                        </label>
                        <label className="space-y-1 text-sm">
                          <span className="font-medium">Quantity</span>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={numberValue(item.quantity)}
                            onChange={(event) => updateItem(index, "quantity", event.target.value)}
                          />
                        </label>
                        <label className="space-y-1 text-sm">
                          <span className="font-medium">Unit</span>
                          <Input
                            value={stringValue(item.unit)}
                            onChange={(event) => updateItem(index, "unit", event.target.value)}
                          />
                        </label>
                        <label className="space-y-1 text-sm">
                          <span className="font-medium">Unit price</span>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={numberValue(item.unit_price)}
                            onChange={(event) =>
                              updateItem(index, "unit_price", event.target.value)
                            }
                          />
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove product row ${index + 1}`}
                          className="self-end"
                          onClick={() =>
                            setReview(
                              (current) =>
                                current && {
                                  ...current,
                                  items: current.items.filter(
                                    (_, itemIndex) => itemIndex !== index,
                                  ),
                                },
                            )
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {rawText && (
              <details className="rounded-md border border-border p-3">
                <summary className="cursor-pointer text-sm font-medium">Raw extracted text</summary>
                <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">
                  {rawText}
                </pre>
              </details>
            )}
          </div>
        )}

        {error && (
          <p
            className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}

        {!review && records.length > 0 && !running && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Review saved PO data</p>
            <div className="max-h-36 space-y-2 overflow-y-auto">
              {records.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => reviewSaved(record)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <span className="font-medium">
                    {record.data.po_number || record.data.reference || "Purchase order"}
                  </span>
                  <span className="text-muted-foreground">
                    {record.data.po_date || new Date(record.created_at).toLocaleDateString()}
                  </span>
                  <span className="col-span-2 truncate text-muted-foreground">
                    {record.data.customer.company_name || "No buyer"} · {record.source.file_name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={running}>
            Cancel
          </Button>
          {review ? (
            <Button type="button" onClick={apply} disabled={running}>
              Put PO details into document
            </Button>
          ) : (
            <Button type="button" onClick={() => void extract()} disabled={!file || running}>
              {running ? <Loader2 className="animate-spin" /> : <ImageUp />}
              {running ? "Extracting PO…" : "Extract PO"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
