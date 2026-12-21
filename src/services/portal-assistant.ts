import { z } from "zod";

export const PORTAL_ASSISTANT_PAGES = [
  { label: "Dashboard", to: "/", aliases: ["dashboard", "home"] },
  {
    label: "Profit & Loss",
    to: "/profit-loss",
    aliases: ["profit and loss", "profit loss", "p and l", "p l"],
  },
  { label: "Daily Tasks", to: "/daily-tasks", aliases: ["daily tasks", "tasks"] },
  {
    label: "Financial Reports",
    to: "/financial-reports",
    aliases: ["financial reports", "financial report"],
  },
  {
    label: "GRN & Invoices",
    to: "/grn&invoicesupdated",
    aliases: ["grn and invoices", "grn invoices", "grn", "goods received notes"],
  },
  { label: "Export Center", to: "/exports", aliases: ["export center", "exports"] },
  { label: "Quotation", to: "/quotation", aliases: ["quotation", "quotations"] },
  { label: "Delivery Note", to: "/delivery-note", aliases: ["delivery note", "delivery notes"] },
  {
    label: "Tax Invoice",
    to: "/tax-invoice",
    aliases: ["tax invoice", "tax invoices", "invoice", "invoices"],
  },
  {
    label: "Statement of Account",
    to: "/statement-of-account",
    aliases: ["statement of account", "statements of account"],
  },
  { label: "Document History", to: "/history", aliases: ["document history", "history"] },
  { label: "Team", to: "/team", aliases: ["team", "team management"] },
  {
    label: "Company Settings",
    to: "/settings",
    aliases: ["company settings", "settings"],
  },
  { label: "My Profile", to: "/profile", aliases: ["my profile", "profile"] },
] as const;

export const PORTAL_ASSISTANT_ROUTES = PORTAL_ASSISTANT_PAGES.map((page) => page.to);

export const portalAssistantReplySchema = z.object({
  answer: z.string().trim().min(1).max(3000),
  actions: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        to: z.enum(PORTAL_ASSISTANT_ROUTES),
      }),
    )
    .max(3),
});

export type PortalAssistantRoute = (typeof PORTAL_ASSISTANT_PAGES)[number]["to"];
export type PortalAssistantReply = z.infer<typeof portalAssistantReplySchema>;

export function resolvePortalAssistantCommand(text: string) {
  const normalized = text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const command =
    /^(?:(?:please|can you|could you|would you)\s+)?(?:open|go to|navigate to|take me to|show me)\s+(?:the\s+)?(.+?)(?:\s+page)?(?:\s+for me)?(?:\s+please)?$/.exec(
      normalized,
    );
  const target = command?.[1]?.trim();
  if (!target) return null;

  return (
    PORTAL_ASSISTANT_PAGES.find(
      (page) =>
        page.aliases.some((alias) => alias === target) || page.label.toLowerCase() === target,
    ) ?? null
  );
}
