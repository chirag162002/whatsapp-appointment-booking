// Payment work done by the server: links, refunds and Razorpay's webhooks.
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { must, type Db } from "@/features/bot/data";
import { decrypt, encrypt } from "@/lib/crypto";
import type { Database, Json } from "@/lib/db/types";
import { cancelLink, createLink, createRefund, RazorpayError, type Account } from "@/lib/razorpay/client";

type Payment = Database["public"]["Tables"]["payments"]["Row"];
type Refund = Database["public"]["Tables"]["refunds"]["Row"];

export async function accountOf(db: Db, clinicId: string): Promise<(Account & { webhookSecret: string }) | null> {
  const [account, secret] = await Promise.all([
    db.from("razorpay_accounts").select("key_id, mode").eq("clinic_id", clinicId).maybeSingle().then(must),
    db.from("razorpay_secrets").select("ciphertext").eq("clinic_id", clinicId).maybeSingle().then(must),
  ]);
  if (!account || !secret) return null;
  const keys = JSON.parse(decrypt(secret.ciphertext)) as { keySecret: string; webhookSecret: string };
  return { keyId: account.key_id, mode: account.mode, ...keys };
}

export async function saveKeys(
  db: Db,
  clinicId: string,
  actorId: string,
  keys: { keyId: string; keySecret: string; webhookSecret: string; mode: string },
) {
  must(
    await db.rpc("save_razorpay_keys", {
      p_clinic: clinicId,
      p_actor: actorId,
      p_key_id: keys.keyId,
      p_mode: keys.mode,
      p_ciphertext: encrypt(JSON.stringify({ keySecret: keys.keySecret, webhookSecret: keys.webhookSecret })),
    }),
  );
}

/** Creates the link at Razorpay and remembers it. */
export async function makeLink(db: Db, payment: Payment): Promise<string> {
  const account = await accountOf(db, payment.clinic_id);
  if (!account) throw new RazorpayError("Razorpay is not connected", false);
  const appointment = must(
    await db
      .from("appointments")
      .select("status, start_at, hold_expires_at")
      .eq("id", payment.appointment_id)
      .single(),
  );
  const clinic = must(await db.from("clinics").select("name").eq("id", payment.clinic_id).single());
  // A held place lapses with its link; otherwise it stays payable until the visit.
  const expiresAt =
    appointment.status === "held"
      ? new Date(appointment.hold_expires_at!)
      : new Date(Math.max(Date.parse(appointment.start_at), Date.now() + 20 * 60_000));
  const link = await createLink(account, {
    paymentId: payment.id,
    amountPaise: payment.amount_paise,
    description: `Appointment at ${clinic.name}`,
    expiresAt,
  });
  must(await db.from("payments").update({ razorpay_link_id: link.id, link_url: link.url }).eq("id", payment.id));
  return link.url;
}

async function workOnLink(db: Db, payment: Payment) {
  if (payment.status === "cancelled") {
    const account = await accountOf(db, payment.clinic_id);
    // Razorpay refuses to cancel a paid or lapsed link; either way there is nothing left to close.
    if (account) {
      await cancelLink(account, payment.razorpay_link_id!).catch((error) => {
        if (error instanceof RazorpayError && error.retry) throw error;
      });
    }
    must(await db.from("payments").update({ link_closed: true }).eq("id", payment.id));
    return;
  }
  try {
    await makeLink(db, payment);
  } catch (error) {
    if (!(error instanceof RazorpayError) || error.retry) throw error;
    Sentry.captureException(error);
    must(await db.from("payments").update({ status: "failed" }).eq("id", payment.id));
    return;
  }
  must(
    await db.rpc("queue_paylink", { p_payment: payment.id }),
  );
}

async function workOnRefund(db: Db, refund: Refund) {
  const [payment, account] = await Promise.all([
    db.from("payments").select("razorpay_payment_id").eq("id", refund.payment_id).single().then(must),
    accountOf(db, refund.clinic_id),
  ]);
  try {
    if (!account) throw new RazorpayError("Razorpay is not connected", false);
    const made = await createRefund(account, payment.razorpay_payment_id!, refund.amount_paise, refund.id);
    must(
      await db
        .from("refunds")
        .update({ razorpay_refund_id: made.id, status: made.status === "failed" ? "failed" : made.status === "processed" ? "processed" : "pending" })
        .eq("id", refund.id),
    );
  } catch (error) {
    // An unknown outcome stays pending, so the same money cannot be asked for twice.
    if (!(error instanceof RazorpayError) || error.retry) throw error;
    Sentry.captureException(error);
    must(await db.from("refunds").update({ status: "failed" }).eq("id", refund.id));
  }
}

export async function processPayments(db: Db) {
  const work = [
    ...must(await db.rpc("claim_payment_work", { p_limit: 20 })).map((p) => () => workOnLink(db, p)),
    ...must(await db.rpc("claim_refunds", { p_limit: 10 })).map((r) => () => workOnRefund(db, r)),
  ];
  for (const job of work) {
    try {
      await job();
    } catch (error) {
      // Tried again when the lease runs out, up to six times.
      Sentry.captureException(error);
    }
  }
}

// Webhooks ---------------------------------------------------------------------

const entity = <T extends z.ZodRawShape>(shape: T) => z.object({ entity: z.object(shape) }).optional();
const webhook = z.object({
  event: z.string(),
  payload: z.object({
    payment_link: entity({ id: z.string(), reference_id: z.string().nullish() }),
    payment: entity({ id: z.string(), amount: z.number().int() }),
    refund: entity({ id: z.string(), payment_id: z.string(), amount: z.number().int() }),
  }),
});
type Stored = { type: "razorpay"; event: string; payload: z.infer<typeof webhook>["payload"] };

/** Saves a verified event, keeping only ids and amounts. The same id again is ignored. */
export async function storeRazorpayEvent(db: Db, clinicId: string, eventId: string, rawBody: string) {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return;
  }
  const parsed = webhook.safeParse(json);
  if (!parsed.success) return;
  const { event, payload } = parsed.data;
  must(
    await db.from("webhook_events").upsert(
      {
        provider: "razorpay",
        event_key: `${clinicId}:${eventId}`,
        clinic_id: clinicId,
        sender: payload.payment_link?.entity.id ?? payload.refund?.entity.payment_id ?? "",
        payload: { type: "razorpay", event, payload } as NonNullable<Json>,
      },
      { onConflict: "provider,event_key", ignoreDuplicates: true },
    ),
  );
}

const paymentIdFrom = (reference: string | null | undefined) =>
  /^[0-9a-f]{32}$/.test(reference ?? "")
    ? reference!.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-")
    : null;

/** Razorpay may also report charges that are nothing to do with us: those are ignored. */
const notOurs = (error: { message: string } | null) => {
  if (error && error.message !== "NOT_FOUND") throw new Error(error.message);
};

export async function handleRazorpay(db: Db, clinicId: string, stored: Stored) {
  const { event, payload } = stored;
  const id = paymentIdFrom(payload.payment_link?.entity.reference_id);
  if (event === "payment_link.paid" && id && payload.payment) {
    const { error } = await db.rpc("apply_payment", {
      p_clinic: clinicId,
      p_payment: id,
      p_rzp_payment: payload.payment.entity.id,
      p_amount: payload.payment.entity.amount,
    });
    notOurs(error);
  } else if ((event === "payment_link.expired" || event === "payment_link.cancelled") && id) {
    must(
      await db
        .from("payments")
        .update({ status: event === "payment_link.expired" ? "expired" : "cancelled", link_closed: true })
        .eq("id", id)
        .eq("clinic_id", clinicId)
        .eq("status", "created"),
    );
  } else if ((event === "refund.processed" || event === "refund.failed") && payload.refund) {
    const { entity: r } = payload.refund;
    const { error } = await db.rpc("apply_refund", {
      p_clinic: clinicId,
      p_rzp_payment: r.payment_id,
      p_rzp_refund: r.id,
      p_amount: r.amount,
      p_status: event === "refund.processed" ? "processed" : "failed",
    });
    notOurs(error);
  }
}
