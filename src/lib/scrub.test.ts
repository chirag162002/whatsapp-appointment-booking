import { describe, expect, it } from "vitest";
import { scrub } from "./scrub";

describe("scrub", () => {
  it("masks phones, emails and invite tokens at any depth", () => {
    const event = {
      message: "failed for +91 98765 43210 and 9876543210",
      request: { url: "https://x.test/invite#token_hash=abc123&type=invite" },
      extra: [{ who: "asha.k@example.com" }],
    };
    expect(scrub(event)).toEqual({
      message: "failed for [phone] and [phone]",
      request: { url: "https://x.test/invite#token_hash=[token]&type=invite" },
      extra: [{ who: "[email]" }],
    });
  });

  it("leaves ids and numbers alone", () => {
    const event = { id: "3f2b9c1e-9876-4321-9876-987654321012", timestamp: 1797397171 };
    expect(scrub(event)).toEqual(event);
  });
});
