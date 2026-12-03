import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FileText, Receipt, Search, Truck } from "lucide-react";
import { toast } from "sonner";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useAllDocuments, useAppPreferences, useSaveAppPreferences } from "@/hooks/use-data";
import { DOC_LABELS, DOC_ROUTES, type DocType } from "@/types";

const icons = { quotation: FileText, delivery_note: Truck, tax_invoice: Receipt };

export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const documents = useAllDocuments();
  const preferences = useAppPreferences();
  const savePreferences = useSaveAppPreferences();
  const navigate = useNavigate();
  const normalized = query.trim().toLocaleLowerCase();
  const results = useMemo(
    () =>
      (documents.data ?? []).filter((doc) =>
        [doc.number, doc.customer.name, doc.poNumber, doc.reference].some((value) =>
          value.toLocaleLowerCase().includes(normalized),
        ),
      ),
    [documents.data, normalized],
  );
  const byType = (type: DocType) => results.filter((doc) => doc.type === type);

  const openDocument = (id: string, type: DocType, searchValue: string) => {
    const previous = preferences.data?.recentSearches ?? [];
    const recentSearches = searchValue
      ? [searchValue, ...previous.filter((item) => item !== searchValue)].slice(0, 6)
      : previous;
    if (preferences.data) {
      savePreferences.mutate(
        { ...preferences.data, recentSearches },
        { onError: (error) => toast.error(error.message) },
      );
    }
    onOpenChange(false);
    setQuery("");
    void navigate({ to: DOC_ROUTES[type], search: { id } });
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <div className="border-b px-3" cmdk-input-wrapper="">
        <div className="flex items-center">
          <Search className="mr-2 size-4 shrink-0 opacity-50" />
          <CommandInput
            placeholder="Search number, customer, PO or reference…"
            value={query}
            onValueChange={setQuery}
          />
        </div>
      </div>
      <CommandList className="max-h-[min(60vh,480px)]">
        {!normalized && (preferences.data?.recentSearches.length ?? 0) > 0 && (
          <>
            <CommandGroup heading="Recent searches">
              {preferences.data?.recentSearches.map((item) => (
                <CommandItem key={item} value={`recent ${item}`} onSelect={() => setQuery(item)}>
                  <Search className="text-muted-foreground" />
                  <span>{item}</span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}
        {normalized && documents.isLoading && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Searching saved documents…
          </p>
        )}
        {normalized && documents.isError && (
          <p role="alert" className="px-4 py-6 text-center text-sm text-destructive">
            {documents.error.message}
          </p>
        )}
        {normalized && !documents.isLoading && !documents.isError && results.length === 0 && (
          <CommandEmpty>
            No documents match “{query}”. Try a document number, customer, PO or reference.
          </CommandEmpty>
        )}
        {normalized &&
          (["tax_invoice", "quotation", "delivery_note"] as const).map((type) => {
            const matches = byType(type);
            if (!matches.length) return null;
            const Icon = icons[type];
            return (
              <CommandGroup key={type} heading={`${DOC_LABELS[type]}s`}>
                {matches.map((doc) => (
                  <CommandItem
                    key={doc.id}
                    value={`${doc.number} ${doc.customer.name} ${doc.poNumber} ${doc.reference}`}
                    onSelect={() => openDocument(doc.id, type, query.trim())}
                  >
                    <Icon className="text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate font-medium">{doc.number}</span>
                    <span className="max-w-[40%] truncate text-xs text-muted-foreground">
                      {doc.customer.name || "No customer"}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        {!normalized && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Search across invoices, quotations and delivery notes.
          </p>
        )}
      </CommandList>
      <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
        <span>Searches number, customer, PO and reference</span>
        <kbd className="rounded border px-1.5 py-0.5">Esc</kbd>
      </div>
    </CommandDialog>
  );
}
