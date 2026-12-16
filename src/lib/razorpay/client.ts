// The few Razorpay calls we make, with a clinic's own keys. Card and UPI details
// are entered on Razorpay's page and never reach us.
import { hmacHex, sameText } from "@/lib/crypto";
import { appUrl, whatsappMode } from "@/lib/env";

export type Account = { keyId: string; keySecret: string; mode: string };

export class RazorpayError extends Error {
  /** `retry` is set when the same request may be sent again later. */
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

/** Pretend payments exist only where messages are pretend too, never in production. */
export const simulatorAllowed = () =>
  whatsappMode() === "simulator" && process.env.VERCEL_ENV !== "production";

export const validSignature = (rawBody: string, header: string | null, secret: string) =>
  header !== null && sameText(hmacHex(secret, rawBody), header);

async function call<T>(account: Account, path: string, body?: object, headers: Record<string, string> = {}) {
  let response: Response;
  try {
    response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${account.keyId}:${account.keySecret}`).toString("base64")}`,
        ...(body && { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new RazorpayError("Razorpay did not answer", true);
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data as T;
  // 409: the same refund is still being processed.
  const retry = response.status >= 500 || response.status === 429 || response.status === 409;
  throw new RazorpayError(data?.error?.description ?? `Razorpay returned ${response.status}`, retry);
}

const simulated = (account: Account) => {
  if (account.mode !== "simulator") return false;
  if (!simulatorAllowed()) throw new RazorpayError("Simulated payments are off here", false);
  return true;
};

/** Throws unless Razorpay accepts the keys. Reads only. */
export async function checkKeys(account: Account) {
  if (!simulated(account)) await call(account, "payment_links/?reference_id=key-check");
}

type Link = { id: string; short_url: string };
type NewLink = { paymentId: string; amountPaise: number; description: string; expiresAt: Date };

/** Our payment id, without dashes to fit Razorpay's 40 characters. */
export const referenceOf = (paymentId: string) => paymentId.replaceAll("-", "");

export async function createLink(account: Account, link: NewLink) {
  const reference = referenceOf(link.paymentId);
  if (simulated(account)) {
    return { id: `plink_sim_${reference}`, url: `${appUrl()}/dev/pay/${link.paymentId}` };
  }
  try {
    const made = await call<Link>(account, "payment_links", {
      amount: link.amountPaise,
      currency: "INR",
      reference_id: reference,
      description: link.description.slice(0, 2048),
      expire_by: Math.floor(link.expiresAt.getTime() / 1000),
      // We send the link ourselves, on WhatsApp, and give Razorpay no patient details.
      notify: { sms: false, email: false },
      reminder_enable: false,
    });
    return { id: made.id, url: made.short_url };
  } catch (error) {
    // An earlier try may have created it before we heard back.
    const found = await call<{ payment_links: Link[] }>(account, `payment_links/?reference_id=${reference}`)
      .then((r) => r.payment_links[0])
      .catch(() => undefined);
    if (!found) throw error;
    return { id: found.id, url: found.short_url };
  }
}

export async function cancelLink(account: Account, linkId: string) {
  if (!simulated(account)) await call(account, `payment_links/${linkId}/cancel`, {});
}

export async function createRefund(account: Account, rzpPaymentId: string, amountPaise: number, key: string) {
  if (simulated(account)) return { id: `rfnd_sim_${referenceOf(key)}`, status: "processed" };
  return call<{ id: string; status: string }>(
    account,
    `payments/${rzpPaymentId}/refund`,
    { amount: amountPaise },
    // The same key on a retry cannot refund twice.
    { "X-Refund-Idempotency": key },
  );
}
