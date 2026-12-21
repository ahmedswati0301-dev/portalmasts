import { describe, expect, it } from "vitest";
import { resolvePortalAssistantCommand } from "./portal-assistant";

describe("resolvePortalAssistantCommand", () => {
  it("opens GRN & Invoices from a natural-language navigation request", () => {
    expect(resolvePortalAssistantCommand("Open GRN & Invoices page")).toMatchObject({
      label: "GRN & Invoices",
      to: "/grn&invoicesupdated",
    });
  });

  it("supports polite navigation requests and common page aliases", () => {
    expect(resolvePortalAssistantCommand("Could you take me to the tax invoices?")).toMatchObject({
      label: "Tax Invoice",
      to: "/tax-invoice",
    });
  });

  it("does not treat regular how-to questions as navigation commands", () => {
    expect(resolvePortalAssistantCommand("How do I open an invoice?")).toBeNull();
  });
});
