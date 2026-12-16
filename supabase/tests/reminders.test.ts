import { beforeAll, describe, expect, it } from "vitest";
import { POST as monitor } from "@/app/api/jobs/monitor/route";
import { storeWebhook } from "@/features/whatsapp/webhook";
import { drain } from "@/features/whatsapp/worker";
import { addDays, istToIso, todayIst } from "@/lib/time";
import { phoneOf, setUpWhatsApp, webhook, type Fixture, type Phone } from "./chat";
import { addStaff, admin, createPlatformAdmin, sql } from "./helpers";

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
beforeAll(async () => {
  platform = await createPlatformAdmin();
});

const HOUR = 3_600_000;
const at = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * HOUR).toISOString();
/** A slot some days ahead, so reminder times are never affected by the time of day. */
const slot = (days: number, time: string) => istToIso(addDays(todayIst(), days), time);

/** A patient who has chatted (so has agreed), and their records. */
async function joined(f: Fixture, name = "Ravi") {
  const phone = phoneOf(f);
  await phone.join();
  const [contact] = await sql<{ id: string }>(
    "select id from public.contacts where clinic_id = $1 and phone = $2",
    [f.clinic, `+${phone.phone}`],
  );
  const [patient] = await sql<{ id: string }>(
    "insert into public.patients (clinic_id, contact_id, name) values ($1, $2, $3) returning id",
    [f.clinic, contact!.id, name],
  );
  return { phone, contact: contact!.id, patient: patient!.id };
}

/** Staff book an appointment, as the dashboard does. */
async function book(f: Fixture, patient: string, start: string) {
  const { data, error } = await f.owner.client.rpc("create_booking", {
    p_doctor: f.doctor,
    p_branch: f.branch,
    p_service: f.service,
    p_patient: patient,
    p_start: start,
    p_source: "phone",
  });
  if (error) throw error;
  return data;
}

type Row = { kind: string | null; status: string; body: string; wa_message_id: string | null };

async function sentTo(contact: string) {
  await drain(admin);
  return sql<Row>(
    `select m.kind, m.status, m.body, m.wa_message_id from public.messages m
     join public.conversations c on c.id = m.conversation_id
     where c.contact_id = $1 and m.kind is not null order by m.id`,
    [contact],
  );
}

const kinds = async (contact: string) => (await sentTo(contact)).map((m) => m.kind);
const remind = async (now: string) => {
  const { error } = await admin.rpc("queue_reminders", { p_now: now });
  if (error) throw error;
};

const tap = async (f: Fixture, phone: Phone, text: string, context: string) => {
  await phone.send({ type: "button", button: { text, payload: text }, context: { id: context } });
};

describe("reminders", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpWhatsApp(platform);
  });

  it("sends each reminder once, a day and two hours before", async () => {
    const p = await joined(f);
    const start = slot(3, "11:00");
    await book(f, p.patient, start);
    expect(await kinds(p.contact)).toEqual(["confirmation"]);

    await remind(at(start, -26));
    expect(await kinds(p.contact)).toEqual(["confirmation"]);
    await remind(at(start, -23));
    await remind(at(start, -22));
    expect(await kinds(p.contact)).toEqual(["confirmation", "reminder24"]);
    await remind(at(start, -1.5));
    await remind(at(start, -1));
    expect(await kinds(p.contact)).toEqual(["confirmation", "reminder24", "reminder2"]);
  });

  it("moves a reminder out of the night", async () => {
    const p = await joined(f);
    const start = slot(4, "09:00");
    await book(f, p.patient, start);
    // Two hours before is 07:00, so it waits for 08:00.
    await remind(slot(4, "07:30"));
    expect(await kinds(p.contact)).not.toContain("reminder2");
    await remind(slot(4, "08:05"));
    expect(await kinds(p.contact)).toContain("reminder2");
  });

  it("never reminds about a moved or cancelled appointment", async () => {
    const p = await joined(f);
    const start = slot(5, "10:00");
    const first = await book(f, p.patient, start);
    const { data: second } = await f.owner.client.rpc("reschedule_appointment", {
      p_id: first,
      p_doctor: f.doctor,
      p_branch: f.branch,
      p_start: slot(6, "10:00"),
    });
    await remind(at(start, -23));
    expect(await kinds(p.contact)).toEqual(["rescheduled"]);

    await f.owner.client.rpc("set_appointment_status", { p_id: second!, p_status: "cancelled" });
    await remind(at(slot(6, "10:00"), -23));
    expect(await kinds(p.contact)).toEqual(["rescheduled", "cancelled"]);
  });

  it("drops a queued reminder when the appointment is cancelled", async () => {
    const p = await joined(f);
    const start = slot(7, "10:00");
    const id = await book(f, p.patient, start);
    await drain(admin);
    await remind(at(start, -23));
    await sql(
      `update public.whatsapp_accounts set status = 'problem' where clinic_id = $1`,
      [f.clinic],
    );
    await drain(admin); // written to the outbox, but the number is paused
    await f.owner.client.rpc("set_appointment_status", { p_id: id, p_status: "cancelled" });
    expect((await f.owner.client.rpc("resume_sending", { p_clinic: f.clinic })).error).toBeNull();
    const rows = await sentTo(p.contact);
    expect(rows.find((r) => r.kind === "reminder24")!.status).toBe("cancelled");
    expect(rows.find((r) => r.kind === "cancelled")!.status).toBe("sent");
  });

  it("does not send what was agreed to when it was queued but no longer is", async () => {
    const p = await joined(f);
    await book(f, p.patient, slot(9, "10:00"));
    await sql("update public.whatsapp_accounts set status = 'problem' where clinic_id = $1", [f.clinic]);
    await drain(admin); // written to the outbox, not sent
    await f.owner.client.rpc("record_consent", { p_patient: p.patient, p_purpose: "utility", p_granted: false });
    await f.owner.client.rpc("resume_sending", { p_clinic: f.clinic });
    expect((await sentTo(p.contact)).map((m) => m.status)).toEqual(["cancelled"]);
  });

  it("respects the clinic's switches", async () => {
    const p = await joined(f);
    const start = slot(8, "11:00");
    await book(f, p.patient, start);
    const off = await f.owner.client.rpc("save_notification_settings", {
      p_clinic: f.clinic,
      p_remind_24h: false,
      p_remind_2h: false,
      p_cancel_cutoff_min: 120,
    });
    expect(off.error).toBeNull();
    await remind(at(start, -23));
    await remind(at(start, -1.5));
    expect(await kinds(p.contact)).toEqual(["confirmation"]);
  });
});

describe("alerts and buttons", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpWhatsApp(platform);
  });

  it("tells booked patients about a delay", async () => {
    const p = await joined(f, "Meena");
    const id = await book(f, p.patient, slot(2, "10:00"));
    // set_delay covers today only, so the trigger is exercised directly.
    const staff = JSON.stringify({ sub: f.owner.id, role: "authenticated" });
    await sql(
      `with who as (select set_config('request.jwt.claims', $2, true))
       update public.appointments set delay_min = 20 from who where id = $1`,
      [id, staff],
    );
    const rows = await sentTo(p.contact);
    expect(rows.at(-1)).toMatchObject({ kind: "delay" });
    expect(rows.at(-1)!.body).toContain("20 minutes");
  });

  it("acts on a button from the message it was on", async () => {
    const p = await joined(f);
    const id = await book(f, p.patient, slot(3, "09:30"));
    const [confirmation] = await sentTo(p.contact);

    await tap(f, p.phone, "Reschedule", confirmation!.wa_message_id!);
    expect(p.phone.choices()[0]!.id).toMatch(/^date:/);
    await tap(f, p.phone, "Cancel", confirmation!.wa_message_id!);
    await p.phone.pick("cancelyes:");
    const [row] = await sql("select status from public.appointments where id = $1", [id]);
    expect(row).toEqual({ status: "cancelled" });
    // The patient did this in the chat, so they are not told again.
    expect(await kinds(p.contact)).toEqual(["confirmation"]);
  });

  it("records a patient's confirmation, and ignores another person's tap", async () => {
    const p = await joined(f);
    const other = await joined(f);
    const id = await book(f, p.patient, slot(4, "09:30"));
    const [confirmation] = await sentTo(p.contact);
    const confirmed = () => sql<{ confirmed_at: Date | null }>(
      "select confirmed_at from public.appointments where id = $1",
      [id],
    );

    await tap(f, other.phone, "Confirm", confirmation!.wa_message_id!);
    expect((await confirmed())[0]!.confirmed_at).toBeNull();
    await tap(f, p.phone, "Confirm", confirmation!.wa_message_id!);
    expect((await confirmed())[0]!.confirmed_at).not.toBeNull();
  });

  it("lists patients to phone when a message may not be sent", async () => {
    const p = await joined(f);
    await p.phone.say("STOP");
    const id = await book(f, p.patient, slot(5, "09:30"));
    await f.owner.client.rpc("set_appointment_status", { p_id: id, p_status: "cancelled" });
    expect(await kinds(p.contact)).toEqual([]);
    const { data } = await f.owner.client
      .from("notices")
      .select("kind, problem")
      .eq("contact_id", p.contact)
      .eq("kind", "cancelled");
    expect(data).toEqual([{ kind: "cancelled", problem: "opted_out" }]);
  });
});

describe("inbox", () => {
  let f: Fixture;
  let p: Awaited<ReturnType<typeof joined>>;
  let chat: string;
  beforeAll(async () => {
    f = await setUpWhatsApp(platform);
    p = await joined(f);
    const [row] = await sql<{ id: string }>("select id from public.conversations where contact_id = $1", [
      p.contact,
    ]);
    chat = row!.id;
  });

  it("marks chats unread and lets staff take over and reply", async () => {
    const unread = () => sql("select unread, mode from public.conversations where id = $1", [chat]);
    expect((await unread())[0]).toMatchObject({ unread: true });
    await f.owner.client.rpc("mark_read", { p_conversation: chat });
    expect((await unread())[0]).toMatchObject({ unread: false, mode: "bot" });

    const reply = await f.owner.client.rpc("send_reply", { p_conversation: chat, p_body: "We will call." });
    expect(reply.error).toBeNull();
    expect((await unread())[0]).toMatchObject({ mode: "human" });
    expect((await sentTo(p.contact)).at(-1)).toMatchObject({ kind: "staff", status: "sent" });
    // The bot stays quiet: nothing has been added since the staff reply.
    expect((await p.phone.say("ok")).map((m) => m.body)).toEqual(["We will call."]);
  });

  it("blocks free text after 24 hours", async () => {
    await sql("update public.conversations set last_inbound_at = now() - interval '25 hours' where id = $1", [
      chat,
    ]);
    const reply = await f.owner.client.rpc("send_reply", { p_conversation: chat, p_body: "Hello" });
    expect(reply.error?.message).toBe("OUTSIDE_WINDOW");
  });

  it("retries a failed message, unless its appointment has changed", async () => {
    const id = await book(f, p.patient, slot(2, "11:30"));
    await drain(admin);
    const [message] = await sql<{ id: string }>(
      "update public.messages set status = 'failed' where appointment_id = $1 returning id",
      [id],
    );
    expect((await f.owner.client.rpc("retry_message", { p_message: Number(message!.id) })).error).toBeNull();
    await sql("update public.messages set status = 'failed' where id = $1", [message!.id]);
    await f.owner.client.rpc("set_appointment_status", { p_id: id, p_status: "cancelled" });
    const again = await f.owner.client.rpc("retry_message", { p_message: Number(message!.id) });
    expect(again.error?.message).toBe("STALE");
  });

  it("flags the account on a payment error from Meta", async () => {
    const [sent] = await p.phone.say("menu").then(() =>
      sql<{ wa_message_id: string }>(
        "select wa_message_id from public.messages where clinic_id = $1 and wa_message_id like 'sim.%' order by id desc limit 1",
        [f.clinic],
      ),
    );
    await storeWebhook(
      admin,
      webhook(f, { statuses: [{ id: sent!.wa_message_id, status: "failed", errors: [{ code: 131042 }] }] }),
    );
    await drain(admin);
    const [account] = await sql("select status from public.whatsapp_accounts where clinic_id = $1", [f.clinic]);
    expect(account).toEqual({ status: "problem" });

    const request = (secret: string) =>
      new Request("http://x", { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    expect((await monitor(request("wrong"))).status).toBe(401);
    const report = await (await monitor(request(process.env.JOBS_SECRET!))).json();
    expect(report.alerts).toContain("A WhatsApp account needs attention");
    await f.owner.client.rpc("resume_sending", { p_clinic: f.clinic });
  });
});

describe("follow-ups and broadcasts", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpWhatsApp(platform);
  });

  it("reminds on the follow-up date, once", async () => {
    const p = await joined(f);
    const due = addDays(todayIst(), 2);
    const made = await f.owner.client.rpc("schedule_follow_up", {
      p_patient: p.patient,
      p_doctor: f.doctor,
      p_due: due,
    });
    expect(made.error).toBeNull();
    await remind(istToIso(due, "09:00"));
    expect(await kinds(p.contact)).toEqual([]);
    await remind(istToIso(due, "10:30"));
    await remind(istToIso(due, "11:30"));
    const rows = await sentTo(p.contact);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("followup");

    await tap(f, p.phone, "Book", rows[0]!.wa_message_id!);
    expect(p.phone.choices().map((c) => c.id)).toContain("who:new");
  });

  it("broadcasts only to people who agreed, and never for a child", async () => {
    const yes = await joined(f);
    const no = await joined(f);
    const child = await joined(f, "Kid");
    await sql("update public.patients set is_minor = true where id = $1", [child.patient]);
    for (const patient of [yes.patient, child.patient]) {
      await f.owner.client.rpc("record_consent", {
        p_patient: patient,
        p_purpose: "marketing",
        p_granted: true,
      });
    }
    expect((await f.owner.client.rpc("broadcast_audience", { p_clinic: f.clinic })).data).toBe(1);
    const send = () =>
      f.owner.client.rpc("send_broadcast", { p_clinic: f.clinic, p_body: "Open on\nSundays" });
    expect((await send()).data).toBe(1);
    expect((await send()).error?.message).toBe("ALREADY_SENT");

    await drain(admin);
    const rows = await sql<{ contact_id: string; body: string }>(
      `select c.contact_id, m.body from public.messages m
       join public.conversations c on c.id = m.conversation_id
       where m.clinic_id = $1 and m.kind = 'broadcast'`,
      [f.clinic],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.contact_id).toBe(yes.contact);
    expect(rows[0]!.body).toContain("Open on Sundays");
    expect(await kinds(no.contact)).toEqual([]);
  });
});

describe("tenant isolation for reminders and inbox", () => {
  let a: Fixture;
  let b: Fixture;
  let theirs: { chat: string; appointment: string; message: number; followUp: string };
  let patient: string;

  beforeAll(async () => {
    a = await setUpWhatsApp(platform);
    b = await setUpWhatsApp(platform);
    for (const f of [a, b]) {
      const p = await joined(f);
      patient = p.patient;
      const appointment = await book(f, p.patient, slot(2, "09:00"));
      await f.owner.client.rpc("schedule_follow_up", {
        p_patient: p.patient,
        p_doctor: f.doctor,
        p_due: addDays(todayIst(), 9),
      });
      await f.owner.client.rpc("record_consent", { p_patient: p.patient, p_purpose: "marketing", p_granted: true });
      await f.owner.client.rpc("send_broadcast", { p_clinic: f.clinic, p_body: "Hello" });
      await drain(admin);
      const [row] = await sql<{ chat: string; message: string; follow: string }>(
        `select c.id as chat, (select max(id) from public.messages where conversation_id = c.id) as message,
           (select id from public.follow_ups where clinic_id = c.clinic_id limit 1) as follow
         from public.conversations c where c.contact_id = $1`,
        [p.contact],
      );
      theirs = { chat: row!.chat, appointment, message: Number(row!.message), followUp: row!.follow };
    }
  });

  it.each(["follow_ups", "broadcasts", "notices"] as const)("shows only the owner's own %s", async (table) => {
    const { data, error } = await a.owner.client.from(table).select("clinic_id");
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
    expect(data!.filter((row) => row.clinic_id !== a.clinic)).toEqual([]);
  });

  it("refuses every action on another clinic", async () => {
    const db = a.owner.client;
    const results = await Promise.all([
      db.rpc("mark_read", { p_conversation: theirs.chat }),
      db.rpc("take_over", { p_conversation: theirs.chat }),
      db.rpc("send_reply", { p_conversation: theirs.chat, p_body: "x" }),
      db.rpc("send_details", { p_appointment: theirs.appointment }),
      db.rpc("retry_message", { p_message: theirs.message }),
      db.rpc("mark_handled", { p_message: theirs.message }),
      db.rpc("cancel_follow_up", { p_id: theirs.followUp }),
      db.rpc("schedule_follow_up", { p_patient: patient, p_doctor: b.doctor, p_due: addDays(todayIst(), 3) }),
      db.rpc("broadcast_audience", { p_clinic: b.clinic }),
      db.rpc("send_broadcast", { p_clinic: b.clinic, p_body: "x" }),
      db.rpc("resume_sending", { p_clinic: b.clinic }),
      db.rpc("save_notification_settings", {
        p_clinic: b.clinic,
        p_remind_24h: false,
        p_remind_2h: false,
        p_cancel_cutoff_min: 0,
      }),
    ]);
    for (const r of results) expect(r.error?.message).toBe("FORBIDDEN");
  });

  it("keeps the job functions for the server, and chats and broadcasts from doctors", async () => {
    for (const call of [
      a.owner.client.rpc("claim_notices", { p_limit: 1 }),
      a.owner.client.rpc("queue_reminders", {}),
      a.owner.client.rpc("queue_health"),
    ]) {
      expect((await call).error?.code).toBe("42501");
    }
    const doctor = await addStaff(a.owner.id, a.clinic, "doctor");
    for (const table of ["broadcasts", "notices", "follow_ups"] as const) {
      expect((await doctor.client.from(table).select("id")).data).toEqual([]);
    }
  });
});
