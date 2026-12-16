// A cell starting with these is run as a formula by spreadsheet programs.
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string | number | null) {
  let text = String(value ?? "");
  if (FORMULA.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** With a byte-order mark, so Excel reads Hindi names correctly. */
export const toCsv = (rows: (string | number | null)[][]) =>
  "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
