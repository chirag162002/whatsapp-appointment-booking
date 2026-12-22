import { after } from "next/server";
import { storeWebhook } from "@/features/whatsapp/webhook";
import { drain } from "@/features/whatsapp/worker";
import { sameText } from "@/lib/crypto";
import { createAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";
import { validSignature } from "@/lib/whatsapp/client";

export const maxDuration = 60;

/** Meta checks that we own the address. */
export function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const ok =
    query.get("hub.mode") === "subscribe" &&
    sameText(query.get("hub.verify_token") ?? "", serverEnv("META_VERIFY_TOKEN"));
  return ok
    ? new Response(query.get("hub.challenge"))
    : new Response("Forbidden", { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"))) {
    return new Response("Bad signature", { status: 401 });
  }
  const db = createAdminClient();
  // Saved first. If saving fails Meta gets an error and sends it again.
  await storeWebhook(db, raw);
  // Best effort for speed; the scheduled job is the guarantee.
  after(() => drain(db));
  return new Response("OK");
}
