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

function makeReply(answer: string, label: string, to: PortalAssistantRoute): PortalAssistantReply {
  return { answer, actions: [{ label, to }] };
}

export function getPortalAssistantAnswer(question: string): PortalAssistantReply | null {
  const text = question
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const romanUrdu = /\b(kaise|kese|kesay|karun|karon|banaun|banau|banao|banaye|hy|hai|kya)\b/.test(
    text,
  );
  const reply = (english: string, roman: string, label: string, to: PortalAssistantRoute) =>
    makeReply(romanUrdu ? roman : english, label, to);
  const includesAny = (...terms: string[]) => terms.some((term) => text.includes(term));

  if (includesAny("invoice", "billing", "bill")) {
    if (
      includesAny("pdf", "print", "download", "share") &&
      includesAny("create", "make", "new", "prepare", "generate", "bana", "banaye", "banau")
    ) {
      return reply(
        "To create and download a Tax Invoice:\n1. Open Tax Invoices. For a new invoice, press Ctrl+N and choose Tax Invoice.\n2. Enter the customer and item details, then click Save.\n3. Press Ctrl+P to open the print/PDF workflow and download or print it.",
        "Tax Invoice banane aur download karne ke liye:\n1. Tax Invoices kholein. Naya invoice banane ke liye Ctrl+N dabakar Tax Invoice choose karein.\n2. Customer aur items ki details bhar kar Save dabayein.\n3. PDF/print ke liye Ctrl+P dabayein aur download karein.",
        "Open Tax Invoices",
        "/tax-invoice",
      );
    }
    if (includesAny("pdf", "print", "download", "share")) {
      return reply(
        "To print or download a Tax Invoice PDF:\n1. Open Tax Invoices and select the invoice.\n2. Choose Print/PDF, or press Ctrl+P while the invoice is open.",
        "Tax Invoice PDF banane ke liye:\n1. Tax Invoices khol kar invoice select karein.\n2. Print/PDF choose karein, ya invoice khula ho to Ctrl+P dabayein.",
        "Open Tax Invoices",
        "/tax-invoice",
      );
    }
    if (includesAny("saved", "save", "stored", "cloud", "where", "find", "search", "history")) {
      return reply(
        "To find a saved invoice:\n1. Open Tax Invoices to view invoice records.\n2. Use Ctrl+K to search, or open Document History for previous document activity.",
        "Saved invoice dhoondne ke liye:\n1. Tax Invoices khol kar apne invoices dekhein.\n2. Ctrl+K se search karein, ya purani activity ke liye Document History kholein.",
        "Open Tax Invoices",
        "/tax-invoice",
      );
    }
    return reply(
      "To create a Tax Invoice:\n1. Open Tax Invoices (or press Ctrl+N).\n2. Enter the customer and invoice details, then add the items.\n3. Click Save. Use Ctrl+P to open the print/PDF workflow.",
      "Tax Invoice banane ke liye:\n1. Tax Invoices kholein, ya Ctrl+N dabayein.\n2. Customer aur invoice ki details bhar kar items add karein.\n3. Save dabayein. PDF/print ke liye Ctrl+P use karein.",
      "Open Tax Invoices",
      "/tax-invoice",
    );
  }

  if (text.includes("quotation")) {
    return reply(
      "To create a quotation:\n1. Open Quotation (or press Ctrl+N).\n2. Enter customer details and add the quoted items.\n3. Save it, then use Ctrl+P for the PDF/print workflow.",
      "Quotation banane ke liye:\n1. Quotation page kholein, ya Ctrl+N dabayein.\n2. Customer details bhar kar items add karein.\n3. Save karein; PDF/print ke liye Ctrl+P use karein.",
      "Open Quotations",
      "/quotation",
    );
  }

  if (includesAny("delivery note", "delivery notes", "dispatch")) {
    return reply(
      "To create a Delivery Note:\n1. Open Delivery Note (or press Ctrl+N).\n2. Enter customer and delivery details, then add the delivered items.\n3. Save it and use Ctrl+P for PDF/printing.",
      "Delivery Note banane ke liye:\n1. Delivery Note page kholein, ya Ctrl+N dabayein.\n2. Customer aur delivery details bhar kar items add karein.\n3. Save karein; PDF/print ke liye Ctrl+P use karein.",
      "Open Delivery Notes",
      "/delivery-note",
    );
  }

  if (includesAny("daily task", "daily tasks", "task", "tasks", "spreadsheet")) {
    return reply(
      "To update Daily Tasks:\n1. Open Daily Tasks and edit the task or spreadsheet rows.\n2. Click Save changes to store your edits.",
      "Daily Tasks update karne ke liye:\n1. Daily Tasks khol kar task ya spreadsheet edit karein.\n2. Changes save karne ke liye Save changes dabayein.",
      "Open Daily Tasks",
      "/daily-tasks",
    );
  }

  if (
    includesAny(
      "profit and loss",
      "profit loss",
      "p and l",
      "financial report",
      "financial reports",
    )
  ) {
    return reply(
      "To review company performance:\n1. Open Financial Reports for invoice, VAT, and sales summaries.\n2. Open Profit & Loss for internal revenue, cost, and profitability records.",
      "Company performance dekhne ke liye:\n1. Invoice, VAT aur sales summaries ke liye Financial Reports kholein.\n2. Revenue, costs aur profitability ke liye Profit & Loss kholein.",
      "Open Financial Reports",
      "/financial-reports",
    );
  }

  if (
    includesAny("document history", "previous document", "old document", "find document", "search")
  ) {
    return reply(
      "To find a previous document:\n1. Press Ctrl+K and search by document details.\n2. For saved changes to a quotation or delivery note, open Document History.",
      "Purana document dhoondne ke liye:\n1. Ctrl+K dabayein aur document ki details search karein.\n2. Quotation ya Delivery Note ki purani changes ke liye Document History kholein.",
      "Open Document History",
      "/history",
    );
  }

  if (includesAny("export", "excel", "spreadsheet", "download report")) {
    return reply(
      "To download reports:\n1. Open Export Center for available document and data exports.\n2. For financial Excel/PDF reports, open Financial Reports and choose an export option.",
      "Reports download karne ke liye:\n1. Document aur data exports ke liye Export Center kholein.\n2. Financial Excel/PDF reports ke liye Financial Reports mein export option choose karein.",
      "Open Export Center",
      "/exports",
    );
  }

  if (includesAny("team", "approve user", "user access", "member")) {
    return reply(
      "To manage company access, open Team. Only an administrator can approve members or change their company role.",
      "Company access manage karne ke liye Team kholein. Members approve karna ya role badalna sirf administrator kar sakta hai.",
      "Open Team",
      "/team",
    );
  }

  return null;
}

export function getAssistantUnavailableReply(): PortalAssistantReply {
  return {
    answer:
      "I can't prepare a custom answer right now, but I can still take you to a portal section. Try asking about invoices, quotations, delivery notes, reports, or daily tasks.",
    actions: [
      { label: "Tax Invoices", to: "/tax-invoice" },
      { label: "Daily Tasks", to: "/daily-tasks" },
      { label: "Financial Reports", to: "/financial-reports" },
    ],
  };
}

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
