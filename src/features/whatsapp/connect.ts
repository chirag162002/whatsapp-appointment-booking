// Connecting a clinic's number, and creating its templates and booking form.
// Called only after the caller's permission has been checked, with the
// server's database client.
import * as Sentry from "@sentry/nextjs";
import { createPrivateKey, createPublicKey, randomInt } from "node:crypto";
import { must, type Db } from "@/features/bot/data";
import { encrypt } from "@/lib/crypto";
import { appUrl, serverEnv, whatsappMode } from "@/lib/env";
import { graphUrl } from "@/lib/whatsapp/client";
import { FLOW_JSON } from "./flow-json";
import { TEMPLATES, templateRequest } from "./templates";

export class ConnectError extends Error {}

async function graph<T>(token: string, path: string, body?: object | FormData | URLSearchParams): Promise<T> {
  const json = body && !(body instanceof FormData) && !(body instanceof URLSearchParams);
  const response = await fetch(`${graphUrl()}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, ...(json && { "Content-Type": "application/json" }) },
    body: json ? JSON.stringify(body) : (body as FormData | URLSearchParams | undefined),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ConnectError(data?.error?.message ?? `Meta returned ${response.status}`);
  return data as T;
}

/** Turns the one-time code from Embedded Signup into the business's token. */
export async function exchangeCode(code: string) {
  const query = new URLSearchParams({
    client_id: serverEnv("META_APP_ID"),
    client_secret: serverEnv("META_APP_SECRET"),
    code,
  });
  const response = await fetch(`${graphUrl()}/oauth/access_token?${query}`, {
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => null);
  if (!data?.access_token) throw new ConnectError("Meta did not accept the sign-up code. Try again.");
  return data.access_token as string;
}

type Connection = {
  clinicId: string;
  wabaId: string;
  phoneNumberId: string;
  token: string;
  /** Set for a number that still has to be moved onto the Cloud API. */
  register: boolean;
};

export async function connectAccount(db: Db, c: Connection) {
  let displayPhone = "Simulator";
  const pin = String(randomInt(100_000, 1_000_000));
  if (whatsappMode() === "meta") {
    // Proves the token really controls this number before it is linked to the clinic.
    const numbers = await graph<{ data: { id: string; display_phone_number: string }[] }>(
      c.token,
      `${c.wabaId}/phone_numbers`,
    );
    const number = numbers.data.find((n) => n.id === c.phoneNumberId);
    if (!number) throw new ConnectError("That number does not belong to the account.");
    displayPhone = number.display_phone_number;
    await graph(c.token, `${c.wabaId}/subscribed_apps`, {});
    if (c.register) await graph(c.token, `${c.phoneNumberId}/register`, { messaging_product: "whatsapp", pin });
  }

  const saved = await db.from("whatsapp_accounts").upsert({
    clinic_id: c.clinicId,
    waba_id: c.wabaId,
    phone_number_id: c.phoneNumberId,
    display_phone: displayPhone,
    status: "connected",
    status_note: "",
    flow_id: null,
  });
  if (saved.error?.code === "23505") throw new ConnectError("That number is connected to another clinic.");
  must(saved);
  must(
    await db.from("whatsapp_secrets").upsert({
      clinic_id: c.clinicId,
      token_ciphertext: encrypt(JSON.stringify({ token: c.token, pin: c.register ? pin : null })),
    }),
  );
  await db.from("audit_log").insert({
    clinic_id: c.clinicId,
    action: "whatsapp.connect",
    entity: "whatsapp_account",
    entity_id: c.phoneNumberId,
  });
  if (whatsappMode() === "meta") await provision(db, c);
}

/** Templates and the form. A failure is noted on the account and does not undo the connection. */
async function provision(db: Db, c: Connection) {
  const notes: string[] = [];
  const attempt = async (what: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (error) {
      Sentry.captureException(error);
      notes.push(`${what}: ${error instanceof ConnectError ? error.message : "failed"}`);
    }
  };

  for (const template of TEMPLATES) {
    for (const language of ["en", "hi"] as const) {
      await attempt(`${template.name} (${language})`, async () => {
        await graph(c.token, `${c.wabaId}/message_templates`, templateRequest(template, language));
        must(
          await db.from("templates").upsert({
            clinic_id: c.clinicId,
            name: template.name,
            language,
            category: template.category ?? "UTILITY",
          }),
        );
      });
    }
  }

  // Without a key the clinic uses the list and button path.
  if (process.env.FLOW_PRIVATE_KEY) {
    await attempt("Booking form", async () => {
      const privateKey = createPrivateKey({
        key: process.env.FLOW_PRIVATE_KEY!,
        passphrase: process.env.FLOW_PRIVATE_KEY_PASSPHRASE,
      });
      const publicKey = createPublicKey(privateKey).export({ type: "spki", format: "pem" });
      await graph(c.token, `${c.phoneNumberId}/whatsapp_business_encryption`, new URLSearchParams({
        business_public_key: String(publicKey),
      }));
      const created = await graph<{ id: string }>(c.token, `${c.wabaId}/flows`, {
        name: `booking-${Date.now()}`,
        categories: ["APPOINTMENT_BOOKING"],
        endpoint_uri: `${appUrl()}/api/whatsapp/flow`,
        flow_json: JSON.stringify(FLOW_JSON),
        publish: true,
      });
      must(await db.from("whatsapp_accounts").update({ flow_id: created.id }).eq("clinic_id", c.clinicId));
    });
  }
  if (notes.length) {
    must(
      await db
        .from("whatsapp_accounts")
        .update({ status_note: notes.join("; ").slice(0, 500) })
        .eq("clinic_id", c.clinicId),
    );
  }
}
