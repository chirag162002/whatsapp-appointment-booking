import { describe, expect, it } from "vitest";
import { inSitting } from "./impact";

describe("inSitting", () => {
  // 2027-01-04 is a Monday. 03:30 UTC is 09:00 in India.
  it("uses India's day and time", () => {
    expect(inSitting("2027-01-04T03:30:00Z", 1, "09:00:00", "12:00:00")).toBe(true);
    expect(inSitting("2027-01-04T06:30:00Z", 1, "09:00:00", "12:00:00")).toBe(false);
    // Sunday evening in UTC is already Monday in India.
    expect(inSitting("2027-01-03T19:00:00Z", 1, "00:00:00", "01:00:00")).toBe(true);
  });
});
