import { z } from "zod";

export const PORTAL_ASSISTANT_ROUTES = [
  "/",
  "/profit-loss",
  "/daily-tasks",
  "/financial-reports",
  "/grn&invoicesupdated",
  "/exports",
  "/quotation",
  "/delivery-note",
  "/tax-invoice",
  "/statement-of-account",
  "/history",
  "/team",
  "/settings",
  "/profile",
] as const;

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

export type PortalAssistantRoute = (typeof PORTAL_ASSISTANT_ROUTES)[number];
export type PortalAssistantReply = z.infer<typeof portalAssistantReplySchema>;
