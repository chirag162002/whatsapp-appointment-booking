import { randomUUID } from "node:crypto";
import { hmacHex, sameText } from "@/lib/crypto";
import { serverEnv, whatsappMode } from "@/lib/env";

export const graphUrl = () =>
  `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v27.0"}`;

/** Meta signs every request with the app secret over the exact bytes it sent. */
export function validSignature(rawBody: string, header: string | null) {
  const expected = `sha256=${hmacHex(serverEnv("META_APP_SECRET"), rawBody)}`;
  return header !== null && sameText(expected, header);
}

/** A message without its recipient: {type: "text", text: {...}} and so on. */
export type Payload = { type: string } & Record<string, unknown>;
export type Recipient = { phone: string | null; wa_user_id: string | null };

export type SendResult =
  | { status: "sent"; id: string }
  | { status: "retry" | "failed"; code: string }
  // Meta may or may not have it, so it must not be sent again by itself.
  | { status: "unknown"; code: string };

const RETRY_CODES = new Set([4, 80007, 130429, 131056, 131057]);

export async function sendMessage(
  phoneNumberId: string,
  token: string,
  to: Recipient,
  payload: Payload,
): Promise<SendResult> {
  if (whatsappMode() === "simulator") return { status: "sent", id: `sim.${randomUUID()}` };

  let response: Response;
  try {
    response = await fetch(`${graphUrl()}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        // Users with usernames may have no phone number, only a business-scoped id.
        ...(to.phone ? { to: to.phone } : { recipient: to.wa_user_id }),
        ...payload,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { status: "unknown", code: "network" };
  }
  const body = await response.json().catch(() => null);
  const id = body?.messages?.[0]?.id;
  if (response.ok && id) return { status: "sent", id };
  const code = body?.error?.code;
  if (response.status === 429 || response.status >= 500 || RETRY_CODES.has(code)) {
    return { status: "retry", code: String(code ?? response.status) };
  }
  if (response.ok) return { status: "unknown", code: "no_id" };
  return { status: "failed", code: String(code ?? response.status) };
}
