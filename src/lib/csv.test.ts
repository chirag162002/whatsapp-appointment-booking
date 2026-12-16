import { expect, it } from "vitest";
import { toCsv } from "./csv";

it("quotes cells and disarms formulas", () => {
  expect(toCsv([["=1+1", 'say "hi"', "+919876543210", null]])).toBe(
    '﻿"\'=1+1","say ""hi""","\'+919876543210",""\r\n',
  );
});
