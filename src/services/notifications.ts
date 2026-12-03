import { todayIso } from "@/services/calc";
import { storage } from "@/services/storage";
import type { ActivityEntry, AppNotification, DocumentDraft, DocumentRecord } from "@/types";

const DAY = 24 * 60 * 60 * 1000;

export async function syncNotifications(
  documents: DocumentRecord[],
  drafts: DocumentDraft[],
  activity: ActivityEntry[],
): Promise<void> {
  const today = todayIso();
  const now = Date.now();
  const active: AppNotification[] = [];

  for (const invoice of documents) {
    if (invoice.type !== "tax_invoice" || invoice.status !== "finalized" || !invoice.dueDate)
      continue;
    if (invoice.dueDate < today) {
      active.push({
        id: `overdue:${invoice.id}`,
        title: `Overdue invoice ${invoice.number}`,
        description: `${invoice.customer.name || "Customer"} · due ${invoice.dueDate}`,
        at: `${invoice.dueDate}T00:00:00.000Z`,
        read: false,
        documentType: invoice.type,
        documentId: invoice.id,
      });
    } else if (invoice.dueDate <= new Date(now + 7 * DAY).toISOString().slice(0, 10)) {
      active.push({
        id: `due:${invoice.id}`,
        title: `Invoice due soon: ${invoice.number}`,
        description: `${invoice.customer.name || "Customer"} · due ${invoice.dueDate}`,
        at: `${invoice.dueDate}T00:00:00.000Z`,
        read: false,
        documentType: invoice.type,
        documentId: invoice.id,
      });
    }
  }

  for (const doc of documents) {
    if (now - new Date(doc.createdAt).getTime() > 7 * DAY) continue;
    active.push({
      id: `created:${doc.id}`,
      title: `Recently created ${doc.type === "tax_invoice" ? "invoice" : doc.type.replace("_", " ")}`,
      description: `${doc.number} · ${doc.customer.name || "No customer"}`,
      at: doc.createdAt,
      read: false,
      documentType: doc.type,
      documentId: doc.id,
    });
  }

  for (const draft of drafts) {
    active.push({
      id: `draft:${draft.id}`,
      title: `Unsaved ${draft.type.replace("_", " ")} draft`,
      description: `${draft.document.number} · Last saved ${new Date(draft.updatedAt).toLocaleString()}`,
      at: draft.updatedAt,
      read: false,
      documentType: draft.type,
      documentId: draft.document.id,
    });
  }

  for (const event of activity) {
    active.push({
      id: `activity:${event.id}`,
      title: "Document activity",
      description: event.message,
      at: event.at,
      read: false,
    });
  }

  const all = await storage.notifications.list();
  const byId = new Map(all.map((entry) => [entry.id, entry]));
  let changed = false;
  for (const next of active) {
    const old = byId.get(next.id);
    const merged = old ? { ...next, read: old.read } : next;
    if (!old || JSON.stringify(old) !== JSON.stringify(merged)) {
      await storage.notifications.upsert(merged);
      changed = true;
    }
  }
  if (changed) {
    window.dispatchEvent(new CustomEvent("document-studio:notifications-updated"));
  }
}
