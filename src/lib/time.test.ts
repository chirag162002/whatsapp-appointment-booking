import { describe, expect, it } from "vitest";
import { formatDateTime } from "./time";

describe("formatDateTime", () => {
  it("shows a late UTC evening as the next day in India", () => {
    const shown = formatDateTime("2026-12-31T20:00:00Z");
    expect(shown).toMatch(/1 Jan 2027/);
    expect(shown).toMatch(/1:30/);
  });
});
