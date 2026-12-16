import { generateKeyPairSync, publicEncrypt, randomBytes, constants, createCipheriv, createDecipheriv } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { decrypt, encrypt, readToken, signToken } from "./crypto";
import { decryptFlow, encryptFlow } from "./whatsapp/flow-crypto";

beforeAll(() => {
  process.env.ENCRYPTION_KEYS = `2:${randomBytes(32).toString("base64")},1:${randomBytes(32).toString("base64")}`;
});

describe("token encryption", () => {
  it("round-trips and still reads values made with an older key", () => {
    expect(decrypt(encrypt("secret"))).toBe("secret");
    const [newer, older] = process.env.ENCRYPTION_KEYS!.split(",");
    process.env.ENCRYPTION_KEYS = older!;
    const stored = encrypt("old");
    process.env.ENCRYPTION_KEYS = `${newer},${older}`;
    expect(decrypt(stored)).toBe("old");
  });

  it("rejects tampering", () => {
    const [v, iv, data, tag] = encrypt("secret").split(".");
    const changed = Buffer.from(data!, "base64").map((b) => b ^ 1);
    expect(() => decrypt([v, iv, Buffer.from(changed).toString("base64"), tag].join("."))).toThrow();
  });
});

describe("signed tokens", () => {
  it("reads only its own, unexpired tokens", () => {
    expect(readToken("k", signToken("k", { a: 1 }, 60))).toMatchObject({ a: 1 });
    expect(readToken("other", signToken("k", { a: 1 }, 60))).toBeNull();
    expect(readToken("k", signToken("k", { a: 1 }, -1))).toBeNull();
    expect(readToken("k", "junk")).toBeNull();
  });
});

describe("Flow encryption", () => {
  it("opens what Meta sends and answers with the flipped IV", () => {
    const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const key = randomBytes(16);
    const iv = randomBytes(16);
    const cipher = createCipheriv("aes-128-gcm", key, iv);
    const data = Buffer.concat([cipher.update('{"action":"ping"}'), cipher.final(), cipher.getAuthTag()]);
    const opened = decryptFlow(
      {
        encrypted_flow_data: data.toString("base64"),
        encrypted_aes_key: publicEncrypt(
          { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
          key,
        ).toString("base64"),
        initial_vector: iv.toString("base64"),
      },
      privateKey.export({ type: "pkcs8", format: "pem" }) as string,
    );
    expect(opened.request).toEqual({ action: "ping" });

    const reply = Buffer.from(encryptFlow({ ok: true }, opened.key, opened.iv), "base64");
    const decipher = createDecipheriv("aes-128-gcm", key, Buffer.from(iv.map((b) => b ^ 0xff)));
    decipher.setAuthTag(reply.subarray(-16));
    expect(Buffer.concat([decipher.update(reply.subarray(0, -16)), decipher.final()]).toString()).toBe(
      '{"ok":true}',
    );
  });
});
