import { todayIso } from "@/services/calc";
import { reserveDocumentNumber } from "@/repositories/documentNumberRepository";
import {
  documentSerial,
  isDocumentNumberForDate,
  nextDocumentNumber,
} from "@/services/document-numbering";
import { legacyTaxInvoiceStorage, storage } from "@/services/storage";
import type { DocumentNumberSaveOptions } from "@/services/storage/types";
import {
  DOC_LABELS,
  DOC_TYPES,
  type CompanySettings,
  type DocType,
  type DocumentVersion,
  type DocumentRecord,
  type LineItem,
} from "@/types";

const newId = () => crypto.randomUUID();

export const blankItem = (): LineItem => ({
  id: newId(),
  code: "",
  description: "",
  qty: 1,
  uom: "Nos",
  unitPrice: 0,
});

const DEFAULT_NOTES: Record<DocType, string> = {
  quotation:
    "Prices are in UAE Dirhams (AED).\nPayment terms: 30 days after invoice date.\nThis quotation is valid for one week.\nAny additional work or items not mentioned above will be charged separately.\nVAT is calculated at 5% on the subtotal, subject to a valid tax invoice.",
  delivery_note: "Items delivered in good condition.",
  tax_invoice: "",
};

const DEFAULT_PAYMENT: Record<DocType, string> = {
  quotation: "100% Cash Advance",
  delivery_note: "",
  tax_invoice: "Cash / CDC / Bank Transfer",
};

export function createBlankDocument(
  type: DocType,
  settings: CompanySettings,
  existingNumbers: string[],
): DocumentRecord {
  const now = new Date().toISOString();
  const date = todayIso();
  return {
    id: newId(),
    type,
    number: nextDocumentNumber(type, date, existingNumbers),
    date,
    dueDate: "",
    poNumber: "",
    reference: "",
    paymentTerms: DEFAULT_PAYMENT[type],
    validity: type === "quotation" ? "7 Days" : "",
    customer: { name: "", address: "", attention: "", trn: "", phone: "", email: "" },
    deliveryLocation: "",
    items: [blankItem()],
    vatPercent: settings.vatPercent,
    currency: settings.currency,
    notes: DEFAULT_NOTES[type],
    costBeforeVat: 0,
    status: "finalized",
    createdAt: now,
    updatedAt: now,
  };
}

export function copyDocumentToType(
  source: DocumentRecord,
  targetType: DocType,
  settings: CompanySettings,
  existingNumbers: string[],
): DocumentRecord {
  if (source.type === targetType) {
    throw new Error("Choose a different document type.");
  }
  const target = createBlankDocument(targetType, settings, existingNumbers);
  const items = source.items.map((item) => ({ ...item, id: newId() }));
  return {
    ...target,
    poNumber: source.poNumber,
    reference: source.reference,
    paymentTerms: source.paymentTerms,
    customer: { ...source.customer },
    deliveryLocation: source.deliveryLocation,
    items,
    vatPercent: source.vatPercent,
    currency: source.currency,
    notes: source.notes,
    costBeforeVat:
      targetType === "tax_invoice"
        ? items.reduce((total, item) => total + item.qty * (item.unitCost ?? 0), 0)
        : 0,
    ...(targetType === "tax_invoice" ? { status: "draft" as const } : {}),
  };
}

export async function prepareDocumentCopy(
  source: DocumentRecord,
  targetType: DocType,
  settings: CompanySettings,
  draftNumbers: string[],
): Promise<{ document: DocumentRecord; invoiceStorageUnavailable: boolean }> {
  let savedDocuments: DocumentRecord[];
  let invoiceStorageUnavailable = false;
  try {
    savedDocuments = await storage.documents[targetType].list();
  } catch (error) {
    if (targetType !== "tax_invoice") throw error;
    savedDocuments = [];
    invoiceStorageUnavailable = true;
  }

  const document = copyDocumentToType(source, targetType, settings, [
    ...savedDocuments.map((candidate) => candidate.number),
    ...draftNumbers,
  ]);
  return { document, invoiceStorageUnavailable };
}

async function logActivity(message: string) {
  await storage.activity.upsert({ id: newId(), at: new Date().toISOString(), message });
  const all = await storage.activity.list();
  // Keep the log short: drop everything but the newest 60 entries.
  const stale = [...all].sort((a, b) => b.at.localeCompare(a.at)).slice(60);
  for (const entry of stale) await storage.activity.remove(entry.id);
}

export async function saveDocument(
  doc: DocumentRecord,
  options: DocumentNumberSaveOptions = {},
): Promise<DocumentRecord> {
  const store = storage.documents[doc.type];
  const all = await store.list();
  let number = doc.number.trim();
  if (!number) throw new Error("Enter a document number before saving.");
  if (all.some((d) => d.id !== doc.id && d.number.trim().toLowerCase() === number.toLowerCase())) {
    throw new Error(`${number} is already used by another ${DOC_LABELS[doc.type].toLowerCase()}.`);
  }
  const previous = all.find((d) => d.id === doc.id);
  const isNew = !previous;
  const now = new Date().toISOString();
  if (isDocumentNumberForDate(doc.type, doc.date, number)) {
    const serial = documentSerial(number);
    if (serial === null) throw new Error("The document serial is invalid.");
    number = await reserveDocumentNumber({
      p_doc_type: doc.type,
      p_document_id: doc.id,
      p_document_date: doc.date,
      p_serial_number: serial,
      p_manual_serial: options.manualSerial ?? false,
      p_is_existing: options.isExisting ?? Boolean(previous),
    });
    if (
      all.some((d) => d.id !== doc.id && d.number.trim().toLowerCase() === number.toLowerCase())
    ) {
      throw new Error(
        `${number} is already used by another ${DOC_LABELS[doc.type].toLowerCase()}.`,
      );
    }
  }
  const saved: DocumentRecord = {
    ...doc,
    number,
    createdAt: isNew ? now : doc.createdAt,
    updatedAt: now,
  };
  if (previous && (doc.type === "quotation" || doc.type === "delivery_note")) {
    const changedFields: string[] = [
      ["number", "Document number"],
      ["date", "Date"],
      ["dueDate", "Due date"],
      ["poNumber", "PO number"],
      ["reference", "Reference"],
      ["paymentTerms", "Payment terms"],
      ["validity", "Validity"],
      ["customer", "Customer details"],
      ["deliveryLocation", "Delivery location"],
      ["items", "Items"],
      ["vatPercent", "VAT rate"],
      ["currency", "Currency"],
      ["notes", "Notes"],
    ]
      .filter(
        ([key]) =>
          JSON.stringify(previous[key as keyof DocumentRecord]) !==
          JSON.stringify(doc[key as keyof DocumentRecord]),
      )
      .map(([, label]) => label ?? "");
    if (changedFields.length) {
      const version: DocumentVersion = {
        id: newId(),
        documentId: doc.id,
        type: doc.type,
        modifiedAt: now,
        changes: changedFields,
        document: previous,
      };
      await storage.versions.upsert(version);
    }
  }
  const persisted = await store.upsert(saved, {
    ...options,
    isExisting: options.isExisting ?? Boolean(previous),
  });
  await logActivity(
    `${isNew ? "Created" : "Updated"} ${DOC_LABELS[saved.type]} ${persisted.number}`,
  );
  return persisted;
}

export async function deleteDocument(doc: DocumentRecord): Promise<void> {
  await storage.documents[doc.type].remove(doc.id);
  await logActivity(`Deleted ${DOC_LABELS[doc.type]} ${doc.number}`);
}

export async function listAllDocuments(): Promise<DocumentRecord[]> {
  const lists = await Promise.all(DOC_TYPES.map((type) => storage.documents[type].list()));
  return lists.flat().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Copies legacy local invoices without deleting the local originals. */
export async function importLegacyTaxInvoices(): Promise<number> {
  const legacy = await legacyTaxInvoiceStorage.list();
  let imported = 0;
  for (const invoice of legacy) {
    await saveDocument(
      { ...invoice, status: invoice.status ?? "finalized" },
      { preserveLegacyNumber: true },
    );
    imported += 1;
  }
  return imported;
}
