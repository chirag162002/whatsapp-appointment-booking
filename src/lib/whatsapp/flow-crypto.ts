// Meta's Flow endpoint encryption: an RSA-wrapped AES-128-GCM key per request.
import {
  constants,
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  privateDecrypt,
} from "node:crypto";

const TAG = 16;

export function decryptFlow(
  body: { encrypted_flow_data: string; encrypted_aes_key: string; initial_vector: string },
  privateKeyPem: string,
  passphrase?: string,
) {
  const key = privateDecrypt(
    {
      key: createPrivateKey({ key: privateKeyPem, passphrase }),
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    Buffer.from(body.encrypted_aes_key, "base64"),
  );
  const data = Buffer.from(body.encrypted_flow_data, "base64");
  const iv = Buffer.from(body.initial_vector, "base64");
  const decipher = createDecipheriv("aes-128-gcm", key, iv);
  decipher.setAuthTag(data.subarray(-TAG));
  const plain = Buffer.concat([decipher.update(data.subarray(0, -TAG)), decipher.final()]);
  return { request: JSON.parse(plain.toString("utf8")) as unknown, key, iv };
}

/** The reply uses the same key with every bit of the IV flipped. */
export function encryptFlow(response: object, key: Buffer, iv: Buffer) {
  const cipher = createCipheriv("aes-128-gcm", key, Buffer.from(iv.map((b) => b ^ 0xff)));
  return Buffer.concat([
    cipher.update(JSON.stringify(response), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
