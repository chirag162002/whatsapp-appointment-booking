import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it.each(["9876543210", "09876543210", "919876543210", "+91 98765-43210"])("reads %s", (input) => {
    expect(normalizePhone(input)).toBe("+919876543210");
  });
  it("keeps foreign numbers", () => expect(normalizePhone("+447911123456")).toBe("+447911123456"));
  it.each(["12345", "1234567890", "+91123", "abc", ""])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});
