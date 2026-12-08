import { describe, expect, it } from "vitest";
import { fitDocumentToOnePage } from "./generate";

describe("fitDocumentToOnePage", () => {
  it("fits content without changing its layout width", () => {
    const page = document.createElement("div");
    const body = document.createElement("div");
    body.className = "doc-body";
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 1200 });
    const pageLine = document.createElement("div");
    pageLine.className = "doc-pageline";
    Object.defineProperty(pageLine, "offsetHeight", { configurable: true, value: 20 });
    const footer = document.createElement("div");
    footer.className = "doc-footer";
    Object.defineProperty(footer, "offsetHeight", { configurable: true, value: 40 });
    page.append(body, pageLine, footer);

    fitDocumentToOnePage(page);

    expect(page.style.getPropertyValue("--doc-fit-scale")).toBe(String(1055 / 1200));
    expect(body.style.width).toBe("");
    expect(body.style.getPropertyValue("zoom")).toBe("");
  });
});
