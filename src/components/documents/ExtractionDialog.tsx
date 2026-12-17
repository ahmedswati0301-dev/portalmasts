import { AlertTriangle, FileText, ImageUp, Loader2, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

interface Props {
  open: boolean;
  type: DocType;
  settings: CompanySettings;
  onApply: (data: PurchaseOrderData) => void;
  onClose: () => void;
}

export function ExtractionDialog({ open, type, settings, onApply, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [records, setRecords] = useState<SavedPurchaseOrder[]>([]);

  useEffect(() => {
    if (!open) return;
    void storage.purchaseOrders.list().then(setRecords).catch(() => setRecords([]));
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
    if (!next) return;
    const accepted = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(next.type);
    if (!accepted) {
      setError("Unsupported file type. Choose JPG, JPEG, PNG, WEBP or PDF.");
      return;
    }
    if (!next.size) {
      setError("The selected file is empty.");
      return;
    }
    if (next.size > PURCHASE_ORDER_MAX_BYTES) {
      setError("That file is larger than 10 MB.");
      return;
    }
    setFile(next);
  };

  const applySaved = (record: SavedPurchaseOrder) => {
    onApply(record.data);
  };

  const extract = async () => {
    if (!file || busy.current) return;
    busy.current = true;
    setRunning(true);
    setError("");
    try {
      const fileHash = await hashFile(file);
      const existing = await findSavedPurchaseOrder(fileHash);
      if (existing) {
        onApply(existing.data);
        return;
      }

      const form = new FormData();
      form.set("supplierName", settings.name);
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const { extractFromFile } = await import("@/services/extraction");
        const extracted = await extractFromFile(
          file,
          {
            name: settings.name,
            trn: settings.trn,
            email: settings.email,
            phone: settings.phone,
          },
          type,
          () => {},
        );
        form.set("documentText", extracted.text);
      } else {
        form.set("file", file);
      }
      const response = await fetch("/api/purchase-orders/extract", {
        method: "POST",
        body: form,
      });
      const payload = await response.json() as
        | { ok: true; data: PurchaseOrderData; model: string }
        | { ok: false; error: string };
      if (!payload.ok) throw new Error(payload.error);

      try {
        await savePurchaseOrder({
          model: payload.model,
          source: {
            file_name: file.name,
            file_type: file.type,
            file_size: file.size,
            file_hash: fileHash,
          },
          data: payload.data,
        });
      } catch {
        setError("The purchase order was extracted, but it could not be saved because browser storage is full.");
        toast.warning("The extracted data is ready, but browser storage is full so the source PO could not be saved.");
      }
      onApply(payload.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be extracted.");
    } finally {
      busy.current = false;
      setRunning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display uppercase text-navy">
            Upload Your Purchase Order
          </DialogTitle>
          <DialogDescription>
            Extract a purchase order with AI. The file is uploaded only after you click Extract Data.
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

        {!file ? (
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
            <span className="mt-1 text-xs text-muted-foreground">or click to browse · maximum 10 MB</span>
          </button>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-md border border-border p-3">
              {preview ? (
                <img src={preview} alt="Purchase order preview" className="size-16 rounded object-cover" />
              ) : (
                <FileText className="size-10 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {file.type || "Unknown type"} · {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
                Replace
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Remove file" onClick={() => setFile(null)}>
                <Trash2 />
              </Button>
            </div>
            {file.type.startsWith("image/") && preview && (
              <img src={preview} alt="Selected purchase order" className="max-h-72 w-full rounded-md border border-border object-contain" />
            )}
          </div>
        )}

        {error && (
          <p className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}

        {records.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Use Existing PO Data</p>
            <div className="max-h-44 space-y-2 overflow-y-auto">
              {records.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => applySaved(record)}
                  className="grid w-full grid-cols-[minmax(0,1fr)_auto] rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-accent"
                >
                  <span className="font-medium">
                    {record.data.po_number || record.data.reference || "Purchase order"}
                  </span>
                  <span className="text-muted-foreground">
                    {record.data.po_date || new Date(record.created_at).toLocaleDateString()}
                  </span>
                  <span className="col-span-2 truncate text-muted-foreground">
                    {record.data.customer.company_name || "No customer"} · {record.source.file_name}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={() => void extract()} disabled={!file || running}>
            {running ? <Loader2 className="animate-spin" /> : null}
            {running ? "Analyzing Purchase Order…" : "Extract Data"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
