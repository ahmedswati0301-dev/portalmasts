import { useState } from "react";
import { EmptyState } from "@/components/common/ui";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAllDocuments } from "@/hooks/use-data";
import { formatLongDate } from "@/services/calc";
import { DOC_LABELS, type DocumentRecord } from "@/types";

interface Props {
  open: boolean;
  currentId: string;
  onPick: (doc: DocumentRecord) => void;
  onClose: () => void;
}

/** Copies the customer, PO details and items of a saved document into the one being written. */
export function ExistingDataDialog({ open, currentId, onPick, onClose }: Props) {
  const documents = useAllDocuments();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = (documents.data ?? []).filter(
    (d) =>
      d.id !== currentId &&
      (!q || [d.number, d.poNumber, d.reference, d.customer.name].some((v) => v.toLowerCase().includes(q))),
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display uppercase text-navy">Use existing data</DialogTitle>
          <DialogDescription>
            Pick a saved document to copy its customer, PO number, reference and items into this one.
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Search saved documents"
          placeholder="Search by number, PO or customer"
          value={query}
          maxLength={100}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {matches.length === 0 ? (
            <EmptyState>{documents.data?.length ? "No saved document matches." : "Nothing has been saved yet."}</EmptyState>
          ) : (
            matches.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onPick(d)}
                className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-accent"
              >
                <span className="truncate font-semibold text-navy">
                  {d.number} · {DOC_LABELS[d.type]}
                </span>
                <span className="text-muted-foreground">{formatLongDate(d.date)}</span>
                <span className="col-span-2 truncate text-muted-foreground">
                  {d.customer.name || "No customer"}
                  {d.poNumber ? ` · PO ${d.poNumber}` : ""} · {d.items.length} item{d.items.length === 1 ? "" : "s"}
                </span>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
