export const DEFAULT_SHEET_ROWS = 50;
export const DEFAULT_SHEET_COLUMNS = 20;
export const MAX_SHEET_ROWS = 500;
export const MAX_SHEET_COLUMNS = 52;
export const MAX_CELL_LENGTH = 10_000;

export function getColumnLabel(index: number) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

export function getCellAddress(row: number, column: number) {
  return `${getColumnLabel(column)}${row + 1}`;
}

export function parseCellAddress(address: string) {
  const match = /^([a-z]+)([1-9]\d*)$/i.exec(address);
  if (!match) return null;

  let column = 0;
  for (const character of match[1].toUpperCase()) {
    column = column * 26 + character.charCodeAt(0) - 64;
  }
  return { row: Number(match[2]) - 1, column: column - 1 };
}

export function parseClipboardCells(value: string) {
  return value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((row) => row.split("\t"));
}
