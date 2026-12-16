import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// AES-256-GCM for third-party tokens. ENCRYPTION_KEYS is "2:base64,1:base64";
// the first key encrypts, any of them decrypts.
function keys(): Map<string, Buffer> {
  const value = process.env.ENCRYPTION_KEYS;
  if (!value) throw new Error("Missing environment variable ENCRYPTION_KEYS");
  return new Map(
    value.split(",").map((entry) => {
      const [version, key] = entry.split(":");
      return [version!, Buffer.from(key!, "base64")];
    }),
  );
}

export function encrypt(text: string): string {
  const [version, key] = keys().entries().next().value!;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [version, ...[iv, data, cipher.getAuthTag()].map((b) => b.toString("base64"))].join(".");
}

export function decrypt(value: string): string {
  const [version, iv, data, tag] = value.split(".");
  const key = keys().get(version!);
  if (!key) throw new Error("Unknown encryption key version");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv!, "base64"));
  decipher.setAuthTag(Buffer.from(tag!, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data!, "base64")), decipher.final()]).toString(
    "utf8",
  );
}

export const hmacHex = (secret: string, data: string) =>
  createHmac("sha256", secret).update(data).digest("hex");

export function sameText(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A signed, expiring value that can be handed to an outside party. */
export function signToken(secret: string, data: object, ttlSeconds: number) {
  const body = Buffer.from(
    JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlSeconds }),
  ).toString("base64url");
  return `${body}.${hmacHex(secret, body)}`;
}

export function readToken<T>(secret: string, token: string): T | null {
  const [body, signature] = token.split(".");
  if (!body || !signature || !sameText(hmacHex(secret, body), signature)) return null;
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  return data.exp > Date.now() / 1000 ? (data as T) : null;
}
