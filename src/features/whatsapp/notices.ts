// Turns "this patient should be told" rows into template messages, checking at
// the last moment that it is still true and still allowed.
import * as Sentry from "@sentry/nextjs";
import { clockLabel, dayLabel, must, type Db } from "@/features/bot/data";
import type { Language } from "@/features/bot/replies";
import type { Database, Json } from "@/lib/db/types";
import { addDays, istToIso, todayIst } from "@/lib/time";
import { templateMessage } from "./templates";
import { formatRupees } from "@/lib/money";

type Notice = Database["public"]["Tables"]["notices"]["Row"];
type Kind = Notice["kind"];

/** Why nothing is sent. `problem` set means staff should know to phone. */
type Skip = { problem: string | null };
type Draft = { name: string; values: string[]; sendBefore: string; sendAfter?: string };

const STALE: Skip = { problem: null };
const DAY = 86_400_000;

const istDate = (value: string) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

async function appointmentDraft(db: Db, notice: Notice, language: Language): Promise<Draft | Skip> {
  const a = must(
    await db
      .from("appointments")
      .select(
        "status, start_at, mode, token_no, delay_min, rescheduled_from, patients(name), doctors(display_name), branches(name, map_url, address)",
      )
      .eq("id", notice.appointment_id!)
      .eq("clinic_id", notice.clinic_id)
      .single(),
  );
  const kind = notice.kind as Kind;
  const expected = kind === "cancelled" ? "cancelled" : "booked";
  const starts = Date.parse(a.start_at) + (kind === "delay" ? a.delay_min * 60_000 : 0);
  if (a.status !== expected || starts <= Date.now()) return STALE;
  // A moved appointment is announced as moved, not as new.
  if (kind === "confirmation" && a.rescheduled_from) return STALE;
  if (kind === "delay" && !a.delay_min) return STALE;

  const patient = a.patients.name;
  const doctor = a.doctors.display_name;
  const day = dayLabel(istDate(a.start_at), language);
  const clock = clockLabel(a.start_at, language);
  const time = a.token_no ? `${clock} (token ${a.token_no})` : clock;
  const branch = a.branches.name;
  const sendBefore = new Date(starts).toISOString();
  const draft = (name: string, ...values: string[]) => ({ name, values, sendBefore });

  if (kind === "reminder24") return draft("appt_reminder_24h", patient, doctor, day, time, branch);
  if (kind === "reminder2") {
    return draft("appt_reminder_2h", patient, doctor, time, a.branches.map_url || a.branches.address || branch);
  }
  if (kind === "delay") {
    const minutes = language === "hi" ? `${a.delay_min} मिनट` : `${a.delay_min} minutes`;
    return draft("appt_delay", patient, doctor, minutes, clockLabel(sendBefore, language));
  }
  if (kind === "cancelled") return draft("appt_cancelled", patient, doctor, day);
  if (kind === "rescheduled") return draft("appt_rescheduled", patient, doctor, day, time);
  return draft("appt_confirmation", patient, doctor, day, time, branch);
}

async function followUpDraft(db: Db, notice: Notice, language: Language): Promise<Draft | Skip> {
  const f = must(
    await db
      .from("follow_ups")
      .select("status, due_on, patients(name), doctors(display_name)")
      .eq("id", notice.follow_up_id!)
      .single(),
  );
  if (f.status !== "scheduled") return STALE;
  return {
    name: "followup_reminder",
    values: [f.patients.name, f.doctors.display_name, dayLabel(f.due_on, language)],
    sendBefore: new Date(Date.now() + 3 * DAY).toISOString(),
  };
}

async function paymentDraft(db: Db, notice: Notice): Promise<Draft | Skip> {
  const p = must(
    await db
      .from("payments")
      .select("status, amount_paise, link_url, receipt_no, appointments(patients(name))")
      .eq("id", notice.payment_id!)
      .single(),
  );
  const name = p.appointments!.patients!.name;
  const amount = formatRupees(p.amount_paise);
  if (notice.kind === "receipt") {
    if (p.status !== "paid") return STALE;
    return {
      name: "payment_receipt",
      values: [name, amount, String(p.receipt_no)],
      sendBefore: new Date(Date.now() + 3 * DAY).toISOString(),
    };
  }
  if (p.status !== "created" || !p.link_url) return STALE;
  return {
    name: "payment_link",
    values: [name, amount, p.link_url],
    sendBefore: new Date(Date.now() + DAY).toISOString(),
  };
}

/** News is never delivered at night. */
function daytime(now = new Date()) {
  const today = todayIst();
  const hour = Number(now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }).slice(0, 2));
  if (hour >= 8 && hour < 21) return undefined;
  const day = hour < 8 ? today : addDays(today, 1);
  return istToIso(day, "08:00");
}

async function broadcastDraft(db: Db, notice: Notice, clinic: string): Promise<Draft> {
  const b = must(await db.from("broadcasts").select("body").eq("id", notice.broadcast_id!).single());
  return {
    name: "clinic_update",
    values: [clinic, b.body],
    sendBefore: new Date(Date.now() + 3 * DAY).toISOString(),
    sendAfter: daytime(),
  };
}

/** The patient's latest yes or no, and for marketing not one given for a child. */
export async function consented(db: Db, contactId: string, purpose: "utility" | "marketing") {
  const latest = must(
    await db
      .from("consents")
      .select("granted, patients(is_minor)")
      .eq("contact_id", contactId)
      .eq("purpose", purpose)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  return Boolean(latest?.granted) && !(purpose === "marketing" && latest?.patients?.is_minor);
}

async function queue(db: Db, notice: Notice): Promise<Skip | null> {
  const [clinic, contact, account] = await Promise.all([
    db.from("clinics").select("name, status").eq("id", notice.clinic_id).single().then(must),
    db.from("contacts").select("language, opted_out_at").eq("id", notice.contact_id).single().then(must),
    db.from("whatsapp_accounts").select("clinic_id").eq("clinic_id", notice.clinic_id).maybeSingle().then(must),
  ]);
  if (clinic.status !== "active") return STALE;
  const language = contact.language as Language;
  const draft = notice.broadcast_id
    ? await broadcastDraft(db, notice, clinic.name)
    : notice.payment_id
      ? await paymentDraft(db, notice)
      : notice.follow_up_id
      ? await followUpDraft(db, notice, language)
      : await appointmentDraft(db, notice, language);
  if ("problem" in draft) return draft;

  if (contact.opted_out_at) return { problem: "opted_out" };
  const purpose = notice.broadcast_id ? "marketing" : "utility";
  if (!(await consented(db, notice.contact_id, purpose))) return { problem: "no_consent" };
  if (!account) return { problem: "not_connected" };

  must(
    await db
      .from("conversations")
      .upsert(
        { clinic_id: notice.clinic_id, contact_id: notice.contact_id },
        { onConflict: "contact_id", ignoreDuplicates: true },
      ),
  );
  const conversation = must(
    await db.from("conversations").select("id").eq("contact_id", notice.contact_id).single(),
  );
  const { payload, body } = templateMessage(draft.name, language, draft.values);
  must(
    await db.from("messages").upsert(
      {
        clinic_id: notice.clinic_id,
        conversation_id: conversation.id,
        direction: "out",
        payload: payload as NonNullable<Json>,
        body,
        dedupe_key: `notice:${notice.id}`,
        status: "queued",
        business_initiated: true,
        kind: notice.kind,
        appointment_id: notice.appointment_id,
        broadcast_id: notice.broadcast_id,
        send_before: draft.sendBefore,
        ...(draft.sendAfter && { next_attempt_at: draft.sendAfter }),
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    ),
  );
  if (notice.follow_up_id) {
    must(await db.from("follow_ups").update({ status: "sent" }).eq("id", notice.follow_up_id));
  }
  return null;
}

export async function processNotices(db: Db, deadline = Date.now() + 20_000) {
  while (Date.now() < deadline) {
    const notices = must(await db.rpc("claim_notices", { p_limit: 50 }));
    if (!notices.length) return;
    // The claim returns rows in no particular order; patients should hear events in order.
    for (const notice of notices.sort((a, b) => a.id - b.id)) {
      try {
        const skip = await queue(db, notice);
        if (skip && notice.follow_up_id) {
          must(await db.from("follow_ups").update({ status: "skipped" }).eq("id", notice.follow_up_id).eq("status", "scheduled"));
        }
        must(
          await db
            .from("notices")
            .update({ done_at: new Date().toISOString(), problem: skip?.problem ?? null })
            .eq("id", notice.id),
        );
      } catch (error) {
        // Tried again when the lease runs out, up to six times.
        Sentry.captureException(error);
      }
    }
  }
}
