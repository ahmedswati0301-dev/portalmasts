import { describe, expect, it } from "vitest";
import { getPortalAssistantAnswer, resolvePortalAssistantCommand } from "./portal-assistant";

describe("getPortalAssistantAnswer", () => {
  it("gives concise Tax Invoice steps and a direct page action", () => {
    expect(getPortalAssistantAnswer("how can i create invoice")).toMatchObject({
      answer: expect.stringContaining("1. Open Tax Invoices"),
      actions: [{ label: "Open Tax Invoices", to: "/tax-invoice" }],
    });
  });

  it("answers the built-in create-and-download invoice question with both workflows", () => {
    const answer = getPortalAssistantAnswer("How do I create and download an invoice?");

    expect(answer?.answer).toContain("Enter the customer and item details");
    expect(answer?.answer).toContain("click Save");
    expect(answer?.answer).toContain("Ctrl+P");
    expect(answer?.actions).toEqual([{ label: "Open Tax Invoices", to: "/tax-invoice" }]);
  });

  it("answers Roman Urdu questions in Roman Urdu", () => {
    expect(getPortalAssistantAnswer("invoice kaise banaun")).toMatchObject({
      answer: expect.stringContaining("Tax Invoice banane ke liye"),
      actions: [{ to: "/tax-invoice" }],
    });
  });

  it("provides direct steps for task changes", () => {
    expect(getPortalAssistantAnswer("How do I save my daily tasks?")).toMatchObject({
      answer: expect.stringContaining("Click Save changes"),
      actions: [{ to: "/daily-tasks" }],
    });
  });

  it("leaves unrecognized questions for the AI assistant", () => {
    expect(getPortalAssistantAnswer("What can this portal do for our workflow?")).toBeNull();
  });
});

describe("resolvePortalAssistantCommand", () => {
  it("opens GRN & Invoices from a natural-language navigation request", () => {
    expect(resolvePortalAssistantCommand("open grn & invoices page")).toMatchObject({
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
