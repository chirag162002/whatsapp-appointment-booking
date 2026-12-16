import { describe, expect, it } from "vitest";
import { rupeesToPaise } from "./money";

describe("rupeesToPaise", () => {
  it("converts whole and decimal rupees exactly", () => {
    expect(rupeesToPaise("300")).toBe(30000);
    expect(rupeesToPaise("0.5")).toBe(50);
    expect(rupeesToPaise("1234.07")).toBe(123407);
  });

  it("rejects anything else", () => {
    for (const bad of ["", "-1", "1,000", "1.234", "abc"]) expect(rupeesToPaise(bad)).toBeNull();
  });
});
