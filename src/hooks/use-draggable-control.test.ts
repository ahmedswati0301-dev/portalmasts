import { describe, expect, it } from "vitest";
import { isNestedInteractiveTarget } from "./use-draggable-control";

describe("isNestedInteractiveTarget", () => {
  it("allows dragging the control button itself", () => {
    const button = document.createElement("button");

    expect(isNestedInteractiveTarget(button, button)).toBe(false);
  });

  it("keeps nested panel buttons clickable instead of starting a drag", () => {
    const header = document.createElement("header");
    const minimizeButton = document.createElement("button");
    header.append(minimizeButton);

    expect(isNestedInteractiveTarget(minimizeButton, header)).toBe(true);
  });
});
