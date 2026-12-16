// What an authenticator app does (RFC 6238), so tests can pass two-step sign-in.
import { createHmac } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function totp(secret: string, at = Date.now()) {
  const bits = [...secret.replace(/=+$/, "")].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac("sha1", key).update(counter).digest();
  const offset = hash.at(-1)! & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

type Mfa = {
  enroll: (o: { factorType: "totp" }) => Promise<{ data: { id: string; totp: { secret: string } } | null; error: unknown }>;
  challengeAndVerify: (o: { factorId: string; code: string }) => Promise<{ error: unknown }>;
};

/** Turns two-step sign-in on for a signed-in client and passes it. */
export async function enrol(mfa: Mfa) {
  const { data, error } = await mfa.enroll({ factorType: "totp" });
  if (error || !data) throw error;
  const verified = await mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  if (verified.error) throw verified.error;
  return data.totp.secret;
}
