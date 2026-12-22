// Turns "this patient should be told" rows into template messages, checking at
// the last moment that it is still true and still allowed.
import * as Sentry from "@sentry/nextjs";
import { clockLabel, dayLabel, must, type Db } from "@/features/bot/data";
import type { Language } from "@/features/bot/replies";
import type { Database, Json } from "@/lib/db/types";
import { templateMessage } from "./templates";

type Notice = Database["public"]["Tables"]["notices"]["Row"];
type Kind = Notice["kind"];

/** Why nothing is sent. `problem` set means staff should know to phone. */
type Skip = { problem: string | null };
type Draft = { name: string; values: string[]; sendBefore: string };

const STALE: Skip = { problem: null };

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

/** The patient's latest yes or no to appointment messages. */
export async function consented(db: Db, contactId: string) {
  const latest = must(
    await db
      .from("consents")
      .select("granted")
      .eq("contact_id", contactId)
      .eq("purpose", "utility")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  return Boolean(latest?.granted);
}

async function queue(db: Db, notice: Notice): Promise<Skip | null> {
  const [clinic, contact, account] = await Promise.all([
    db.from("clinics").select("name, status").eq("id", notice.clinic_id).single().then(must),
    db.from("contacts").select("language, opted_out_at").eq("id", notice.contact_id).single().then(must),
    db.from("whatsapp_accounts").select("clinic_id").eq("clinic_id", notice.clinic_id).maybeSingle().then(must),
  ]);
  if (clinic.status !== "active") return STALE;
  const language = contact.language as Language;
  // Only appointment messages are sent; anything else left in the queue is dropped.
  if (!notice.appointment_id || notice.payment_id) return STALE;
  const draft = await appointmentDraft(db, notice, language);
  if ("problem" in draft) return draft;

  if (contact.opted_out_at) return { problem: "opted_out" };
  if (!(await consented(db, notice.contact_id))) return { problem: "no_consent" };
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
        send_before: draft.sendBefore,
      },
      { onConflict: "dedupe_key", ignoreDuplicates: true },
    ),
  );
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
