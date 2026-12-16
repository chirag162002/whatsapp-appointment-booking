// The job runner: handles saved events, then sends what is waiting.
import * as Sentry from "@sentry/nextjs";
import { must, type Db } from "@/features/bot/data";
import { preview, type Language } from "@/features/bot/replies";
import { respond, type Input, type State } from "@/features/bot/bot";
import { decrypt } from "@/lib/crypto";
import type { Database, Json } from "@/lib/db/types";
import { sendMessage, type Payload } from "@/lib/whatsapp/client";
import { consented, processNotices } from "./notices";
import { actionOf } from "./templates";
import { handleRazorpay, processPayments } from "@/features/payments/service";

type Event = Database["public"]["Tables"]["webhook_events"]["Row"];
type Status = Database["public"]["Enums"]["message_status"];

const MAX_ATTEMPTS = 6;
/** Replies to one person per hour, so a loop or abuse cannot run up a bill. */
const HOURLY_REPLIES = 30;
const BACKOFF_MIN = [1, 5, 15, 60, 240];
const ACCOUNT_CODES = new Set(["131042", "131031", "368", "190"]);

const later = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

// Events ----------------------------------------------------------------------

type Inbound = {
  id: string;
  from?: string;
  from_user_id?: string;
  type: string;
  text?: { body: string };
  button?: { payload: string; text: string };
  /** Which of our messages a button belongs to. */
  context?: { id?: string };
  interactive?: {
    type: string;
    button_reply?: { id: string; title: string };
    list_reply?: { id: string; title: string };
    nfm_reply?: { response_json: string };
  };
};

export function readInput(message: Inbound): { input: Input; body: string } {
  const choice = message.interactive?.button_reply ?? message.interactive?.list_reply;
  if (message.type === "text" && message.text) {
    return { input: { kind: "text", text: message.text.body }, body: message.text.body };
  }
  if (choice) return { input: { kind: "choice", id: choice.id }, body: choice.title };
  if (message.button) {
    return { input: { kind: "text", text: message.button.text }, body: message.button.text };
  }
  if (message.interactive?.nfm_reply) {
    let response: Record<string, unknown> = {};
    try {
      response = JSON.parse(message.interactive.nfm_reply.response_json);
    } catch {
      // An unreadable form answer falls back to the menu.
    }
    return { input: { kind: "flow", response }, body: "Form sent" };
  }
  return { input: { kind: "media" }, body: `[${message.type} not saved]` };
}

/** The person behind a message: by WhatsApp user id first, then by phone. */
async function contactFor(db: Db, clinicId: string, message: Inbound) {
  const userId = message.from_user_id || null;
  const phone = message.from ? `+${message.from.replace(/^\+/, "")}` : null;
  const find = async (column: "wa_user_id" | "phone", value: string | null) =>
    value
      ? must(await db.from("contacts").select("*").eq("clinic_id", clinicId).eq(column, value).maybeSingle())
      : null;

  const found = (await find("wa_user_id", userId)) ?? (await find("phone", phone));
  if (!found) {
    return must(
      await db.from("contacts").insert({ clinic_id: clinicId, wa_user_id: userId, phone }).select("*").single(),
    );
  }
  // A desk-added contact writing for the first time gains its WhatsApp id.
  if (userId && found.wa_user_id !== userId) {
    await db.from("contacts").update({ wa_user_id: userId }).eq("id", found.id);
  }
  return found;
}

/** A template button acts on the appointment that template was about. */
async function tapped(db: Db, conversationId: string, message: Inbound): Promise<Input | null> {
  const action = message.button && actionOf(message.button.text);
  if (!action) return null;
  if (action === "stop") return { kind: "text", text: "stop" };
  const original = message.context?.id
    ? must(
        await db
          .from("messages")
          .select("appointment_id")
          .eq("conversation_id", conversationId)
          .eq("wa_message_id", message.context.id)
          .maybeSingle(),
      )
    : null;
  return { kind: "choice", id: `t:${action}:${original?.appointment_id ?? ""}` };
}

async function handleMessage(db: Db, event: Event, message: Inbound) {
  const clinicId = event.clinic_id!;
  const [clinic, account, contact] = await Promise.all([
    db.from("clinics").select("id, name, slug, status, pay_mode").eq("id", clinicId).single().then(must),
    db.from("whatsapp_accounts").select("flow_id").eq("clinic_id", clinicId).single().then(must),
    contactFor(db, clinicId, message),
  ]);
  must(
    await db
      .from("conversations")
      .upsert({ clinic_id: clinicId, contact_id: contact.id }, { onConflict: "contact_id", ignoreDuplicates: true }),
  );
  const conversation = must(await db.from("conversations").select("*").eq("contact_id", contact.id).single());
  const { input, body } = readInput(message);
  must(
    await db.from("messages").upsert(
      {
        clinic_id: clinicId,
        conversation_id: conversation.id,
        direction: "in",
        payload: message as unknown as NonNullable<Json>,
        body,
        dedupe_key: `in:${message.id}`,
        wa_message_id: message.id,
        status: "received",
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    ),
  );

  const outcome = await respond(
    {
      db,
      clinic,
      flowId: account.flow_id,
      contact: {
        id: contact.id,
        language: contact.language as Language,
        opted_out_at: contact.opted_out_at,
      },
      conversation: {
        id: conversation.id,
        mode: conversation.mode as "bot" | "human",
        state: conversation.state as State,
        lastInboundAt: conversation.last_inbound_at,
      },
      messageId: message.id,
    },
    (await tapped(db, conversation.id, message)) ?? input,
  );

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const sent = await db
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("conversation_id", conversation.id)
    .eq("direction", "out")
    .gte("created_at", hourAgo);
  const replies = (sent.count ?? 0) >= HOURLY_REPLIES ? [] : outcome.replies;

  // Recorded after answering, so the bot sees when the patient last wrote before this.
  must(await db.from("conversations").update({ last_inbound_at: event.received_at }).eq("id", conversation.id));
  must(
    await db.rpc("finish_event", {
      p_event: event.id,
      p_conversation: conversation.id,
      p_state: outcome.state,
      p_mode: outcome.mode,
      p_replies: replies.map((payload) => ({ payload, body: preview(payload) })) as Json,
    }),
  );
}

async function handlePayment(db: Db, event: Event, stored: Parameters<typeof handleRazorpay>[2]) {
  await handleRazorpay(db, event.clinic_id!, stored);
  must(await db.from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id));
}

const RANK: Record<string, Status[]> = {
  // A status only moves forward, whatever order the webhooks arrive in.
  sent: ["sending", "unknown"],
  delivered: ["sending", "unknown", "sent"],
  read: ["sending", "unknown", "sent", "delivered"],
  failed: ["sending", "unknown", "sent"],
};

type Delivery = { id: string; status: string; errors?: { code: number }[] };

async function handleStatus(db: Db, event: Event, delivery: Delivery) {
  const from = RANK[delivery.status];
  if (from) {
    const code = delivery.errors?.[0]?.code;
    must(
      await db
        .from("messages")
        .update({ status: delivery.status as Status, error_code: code ? String(code) : null })
        .eq("wa_message_id", delivery.id)
        .eq("clinic_id", event.clinic_id!)
        .in("status", from),
    );
    if (code && ACCOUNT_CODES.has(String(code))) await flagAccount(db, event.clinic_id!, String(code));
  }
  must(await db.from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id));
}

async function flagAccount(db: Db, clinicId: string, code: string) {
  await db
    .from("whatsapp_accounts")
    .update({ status: "problem", status_note: `Meta error ${code}` })
    .eq("clinic_id", clinicId);
  Sentry.captureMessage(`WhatsApp account problem ${code}`, { level: "error", tags: { clinicId } });
}

type TemplateUpdate = {
  event: string;
  message_template_name: string;
  message_template_language: string;
  reason?: string | null;
};

async function handleTemplate(db: Db, event: Event, value: TemplateUpdate) {
  must(
    await db
      .from("templates")
      .update({ status: value.event, rejection_reason: value.reason ?? "" })
      .eq("clinic_id", event.clinic_id!)
      .eq("name", value.message_template_name)
      .eq("language", value.message_template_language),
  );
  must(await db.from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id));
}

export async function processEvents(db: Db, deadline = Date.now() + 40_000) {
  while (Date.now() < deadline) {
    const events = must(await db.rpc("claim_events", { p_limit: 20 }));
    if (!events.length) return;
    for (const event of events) {
      const payload = event.payload as
        | { type: "message"; message: Inbound }
        | { type: "status"; status: Delivery }
        | { type: "template"; value: TemplateUpdate }
        | Parameters<typeof handleRazorpay>[2];
      try {
        if (payload.type === "message") await handleMessage(db, event, payload.message);
        else if (payload.type === "razorpay") await handlePayment(db, event, payload);
        else if (payload.type === "status") await handleStatus(db, event, payload.status);
        else await handleTemplate(db, event, payload.value);
      } catch (error) {
        Sentry.captureException(error);
        const dead = event.attempts >= MAX_ATTEMPTS;
        await db
          .from("webhook_events")
          .update({
            error: String(error).slice(0, 500),
            locked_until: later(BACKOFF_MIN[event.attempts - 1] ?? 240),
            processed_at: dead ? new Date().toISOString() : null,
          })
          .eq("id", event.id);
      }
    }
  }
}

// Sending ----------------------------------------------------------------------

type Message = Database["public"]["Tables"]["messages"]["Row"];
type Change = Database["public"]["Tables"]["messages"]["Update"];

async function deliver(db: Db, message: Message): Promise<Change> {
  const conversation = must(
    await db
      .from("conversations")
      .select("contact_id, last_inbound_at, contacts(phone, wa_user_id, opted_out_at)")
      .eq("id", message.conversation_id)
      .single(),
  );
  const payload = message.payload as Payload;
  if (message.business_initiated) {
    // Agreement may have been withdrawn while the message waited.
    const purpose = message.kind === "broadcast" ? "marketing" : "utility";
    const allowed = await consented(db, conversation.contact_id, purpose);
    if (conversation.contacts.opted_out_at || !allowed) return { status: "cancelled" };
  }
  // Outside 24 hours of their last message only approved templates may be sent.
  const open = Date.now() - Date.parse(conversation.last_inbound_at ?? "1970-01-01") < 86_400_000;
  if (!open && payload.type !== "template") return { status: "failed", error_code: "131047" };

  const account = must(
    await db
      .from("whatsapp_accounts")
      .select("phone_number_id, whatsapp_secrets(token_ciphertext)")
      .eq("clinic_id", message.clinic_id)
      .single(),
  );
  const secret = JSON.parse(decrypt(account.whatsapp_secrets!.token_ciphertext)) as { token: string };
  const result = await sendMessage(account.phone_number_id, secret.token, conversation.contacts, payload);

  if (result.status === "sent") return { status: "sent", wa_message_id: result.id };
  if (ACCOUNT_CODES.has(result.code)) await flagAccount(db, message.clinic_id, result.code);
  if (result.status === "retry" && message.attempts <= BACKOFF_MIN.length) {
    return {
      status: "queued",
      error_code: result.code,
      next_attempt_at: later(BACKOFF_MIN[message.attempts - 1]!),
    };
  }
  return { status: result.status === "retry" ? "failed" : result.status, error_code: result.code };
}

export async function sendDue(db: Db, deadline = Date.now() + 15_000) {
  // For use after a restore, while we check nothing would be sent twice.
  if (process.env.SENDING_PAUSED === "true") return;
  while (Date.now() < deadline) {
    const messages = must(await db.rpc("claim_messages", { p_limit: 20 }));
    if (!messages.length) return;
    for (const message of messages) {
      try {
        const change = await deliver(db, message);
        must(await db.from("messages").update({ ...change, locked_until: null }).eq("id", message.id));
      } catch (error) {
        // Left as "sending": the lease runs out and it becomes "unknown", never a resend.
        Sentry.captureException(error);
      }
    }
  }
}

export async function drain(db: Db) {
  await processEvents(db);
  await processPayments(db);
  // After events, so a STOP is seen before anything new is queued.
  await processNotices(db);
  await sendDue(db);
}
