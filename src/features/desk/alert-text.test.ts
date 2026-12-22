import { describe, expect, it } from "vitest";
import { alertText } from "./alert-text";

const appointment = { start_at: "2026-12-23T06:00:00Z", patients: { name: "Asha" } };

describe("alertText", () => {
  it("says who, what and why", () => {
    const text = alertText({ kind: "cancelled", problem: "no_consent", appointment, family: [] });
    expect(text.name).toBe("Asha");
    expect(text.reason).toMatch(/^Cancelled 23 Dec 2026.*11:30.*\(has not agreed to messages\)$/);
  });

  it("names everyone on the number when there is no appointment", () => {
    const text = alertText({ kind: null, appointment: null, family: [{ name: "Asha" }, { name: "Ravi" }] });
    expect(text).toEqual({ name: "Asha, Ravi", reason: "Chat reply" });
  });
});
