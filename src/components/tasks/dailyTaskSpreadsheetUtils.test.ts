import { describe, expect, it } from "vitest";
import {
  getCellAddress,
  getColumnLabel,
  parseCellAddress,
  parseClipboardCells,
} from "./dailyTaskSpreadsheetUtils";

describe("daily task spreadsheet utilities", () => {
  it("uses spreadsheet column labels beyond Z", () => {
    expect(getColumnLabel(0)).toBe("A");
    expect(getColumnLabel(25)).toBe("Z");
    expect(getColumnLabel(26)).toBe("AA");
    expect(getCellAddress(4, 27)).toBe("AB5");
  });

  it("parses cell addresses and pasted tab-separated ranges", () => {
    expect(parseCellAddress("AA12")).toEqual({ row: 11, column: 26 });
    expect(parseCellAddress("A0")).toBeNull();
    expect(parseClipboardCells("one\ttwo\r\nthree\tfour")).toEqual([
      ["one", "two"],
      ["three", "four"],
    ]);
  });
});
