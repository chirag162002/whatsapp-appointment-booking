import * as Sentry from "@sentry/nextjs";
import { ExpiredFlow, handleFlow } from "@/features/whatsapp/flow";
import { createAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";
import { validSignature } from "@/lib/whatsapp/client";
import { decryptFlow, encryptFlow } from "@/lib/whatsapp/flow-crypto";

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"))) {
    return new Response("Bad signature", { status: 432 });
  }
  let message: ReturnType<typeof decryptFlow>;
  try {
    message = decryptFlow(
      JSON.parse(raw),
      serverEnv("FLOW_PRIVATE_KEY"),
      process.env.FLOW_PRIVATE_KEY_PASSPHRASE,
    );
  } catch (error) {
    Sentry.captureException(error);
    // Tells Meta to fetch our public key again.
    return new Response("Cannot decrypt", { status: 421 });
  }
  try {
    const response = await handleFlow(createAdminClient(), message.request);
    return new Response(encryptFlow(response, message.key, message.iv), {
      headers: { "Content-Type": "text/plain" },
    });
  } catch (error) {
    if (error instanceof ExpiredFlow) return new Response("Expired", { status: 427 });
    throw error;
  }
}
