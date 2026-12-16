import { randomInt, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/webhooks/whatsapp/route";
import { connectAccount } from "@/features/whatsapp/connect";
import { handleFlow } from "@/features/whatsapp/flow";
import { storeWebhook } from "@/features/whatsapp/webhook";
import { drain, sendDue } from "@/features/whatsapp/worker";
import { addStaff, admin, createPlatformAdmin, setUpClinic, sql } from "./helpers";

type Fixture = Awaited<ReturnType<typeof setUpWhatsApp>>;
type Sent = { id: number; body: string; status: string; payload: Record<string, never> };
type Choice = { id: string; title: string };

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;

/** A clinic with a connected number, open every day from nine to twelve. */
async function setUpWhatsApp() {
  const f = await setUpClinic(platform);
  await sql(
    `insert into public.schedules (clinic_id, doctor_id, branch_id, weekday, start_time, end_time, slot_min)
     select $1, $2, $3, d, '09:00', '12:00', 30 from generate_series(0, 6) d`,
    [f.clinic, f.doctor, f.branch],
  );
  const number = String(randomInt(10 ** 11, 10 ** 12));
  await connectAccount(admin, {
    clinicId: f.clinic,
    wabaId: number,
    phoneNumberId: number,
    token: "simulator",
    register: false,
  });
  return { ...f, number };
}

const webhook = (f: Fixture, value: object, field = "messages") =>
  JSON.stringify({
    entry: [{ id: f.number, changes: [{ field, value: { metadata: { phone_number_id: f.number }, ...value } }] }],
  });

/** One patient's phone. Each call returns what the bot sent back. */
function phoneOf(f: Fixture) {
  const phone = `919${randomInt(10 ** 8, 10 ** 9)}`;
  let seen = 0;
  let last: Sent[] = [];

  const send = async (content: object, id = `wamid.${randomUUID()}`) => {
    const message = { id, from: phone, from_user_id: `IN.${phone}`, ...content };
    await storeWebhook(admin, webhook(f, { messages: [message] }));
    await drain(admin);
    last = await sql<Sent>(
      `select m.id, m.body, m.status, m.payload from public.messages m
       join public.conversations c on c.id = m.conversation_id
       join public.contacts k on k.id = c.contact_id
       where k.clinic_id = $1 and k.phone = $2 and m.direction = 'out' and m.id > $3 order by m.id`,
      [f.clinic, `+${phone}`, seen],
    );
    seen = Number(last.at(-1)?.id ?? seen);
    return last;
  };

  const choices = (): Choice[] => {
    const action = (last.at(-1)?.payload as { interactive?: { action: never } })?.interactive?.action as
      | { buttons?: { reply: Choice }[]; sections?: { rows: Choice[] }[] }
      | undefined;
    return action?.buttons?.map((b) => b.reply) ?? action?.sections?.[0]?.rows ?? [];
  };
  const tap = (id: string) =>
    send({ type: "interactive", interactive: { type: "list_reply", list_reply: { id, title: id } } });
  /** Taps the first offered choice whose id starts this way. */
  const pick = (prefix: string, index = 0) => {
    const found = choices().filter((c) => c.id.startsWith(prefix))[index];
    if (!found) throw new Error(`No ${prefix} in ${JSON.stringify(last.map((m) => m.body))}`);
    return tap(found.id);
  };
  const say = (body: string) => send({ type: "text", text: { body } });

  return {
    phone, send, say, tap, pick, choices,
    text: () => last.map((m) => m.body).join("\n"),
    /** Language, notice and consent. */
    async join() {
      await say("Hi");
      await pick("lang:en");
      return pick("agree");
    },
  };
}
type Phone = ReturnType<typeof phoneOf>;

/** From the menu to the confirm step for a new patient on a later day. */
async function toConfirm(p: Phone, name: string) {
  await p.pick("menu:book");
  await p.say(name);
  await p.pick("age:adult");
  await p.pick("relation:self");
  await p.pick("date:", 2);
  return p.pick("time:");
}

const appointments = (f: Fixture) =>
  sql<{ id: string; status: string; source: string; start_at: Date }>(
    "select id, status, source, start_at from public.appointments where clinic_id = $1 order by created_at",
    [f.clinic],
  );

beforeAll(async () => {
  platform = await createPlatformAdmin();
});

describe("webhook", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpWhatsApp();
  });

  it("answers Meta's verification only with the right token", async () => {
    const url = "http://x/api/webhooks/whatsapp?hub.mode=subscribe&hub.challenge=42&hub.verify_token=";
    expect(await GET(new Request(url + process.env.META_VERIFY_TOKEN)).text()).toBe("42");
    expect(GET(new Request(`${url}wrong`)).status).toBe(403);
  });

  it("stores nothing when the signature is wrong", async () => {
    const id = `wamid.${randomUUID()}`;
    const request = new Request("http://x", {
      method: "POST",
      headers: { "x-hub-signature-256": "sha256=00" },
      body: webhook(f, { messages: [{ id, from: "919800000009", type: "text" }] }),
    });
    expect((await POST(request)).status).toBe(401);
    expect(await sql("select 1 from public.webhook_events where event_key = $1", [`msg:${id}`])).toEqual([]);
  });

  it("processes a repeated message once", async () => {
    const p = phoneOf(f);
    const id = `wamid.${randomUUID()}`;
    expect(await p.send({ type: "text", text: { body: "Hi" } }, id)).toHaveLength(1);
    expect(await p.send({ type: "text", text: { body: "Hi" } }, id)).toHaveLength(0);
  });

  it("handles a batch from one person in order", async () => {
    const phone = `919${randomInt(10 ** 8, 10 ** 9)}`;
    const message = (body: string) => ({ id: `wamid.${randomUUID()}`, from: phone, type: "text", text: { body } });
    await storeWebhook(admin, webhook(f, { messages: [message("Hi"), message("menu"), message("STOP")] }));
    await drain(admin);
    const rows = await sql<{ body: string }>(
      `select m.body from public.messages m join public.conversations c on c.id = m.conversation_id
       join public.contacts k on k.id = c.contact_id where k.phone = $1 and m.direction = 'out' order by m.id`,
      [`+${phone}`],
    );
    expect(rows.at(-1)!.body).toContain("You will not get messages");
    expect(rows).toHaveLength(3);
  });

  it("keeps an unknown number's events without acting on them", async () => {
    const id = `wamid.${randomUUID()}`;
    await storeWebhook(
      admin,
      JSON.stringify({
        entry: [{ id: "1", changes: [{ field: "messages", value: { metadata: { phone_number_id: "nobody" }, messages: [{ id }] } }] }],
      }),
    );
    const [row] = await sql<{ clinic_id: string | null; processed_at: Date | null }>(
      "select clinic_id, processed_at from public.webhook_events where event_key = $1",
      [`msg:${id}`],
    );
    expect(row).toMatchObject({ clinic_id: null });
    expect(row!.processed_at).not.toBeNull();
  });

  it("moves a delivery status forward only", async () => {
    const p = phoneOf(f);
    const [sent] = await p.say("Hi");
    const [delivered] = await sql<{ wa_message_id: string }>(
      "select wa_message_id from public.messages where id = $1",
      [sent!.id],
    );
    const wa_message_id = delivered!.wa_message_id;
    for (const status of ["read", "delivered", "sent", "failed"]) {
      await storeWebhook(admin, webhook(f, { statuses: [{ id: wa_message_id, status }] }));
      await drain(admin);
    }
    const [row] = await sql("select status from public.messages where id = $1", [sent!.id]);
    expect(row).toEqual({ status: "read" });
  });

  it("records template approval", async () => {
    await sql(
      "insert into public.templates (clinic_id, name, language, category) values ($1, 'appt_delay', 'hi', 'UTILITY')",
      [f.clinic],
    );
    const value = { event: "APPROVED", message_template_name: "appt_delay", message_template_language: "hi" };
    await storeWebhook(admin, webhook(f, value, "message_template_status_update"));
    await drain(admin);
    const [row] = await sql("select status from public.templates where clinic_id = $1", [f.clinic]);
    expect(row).toEqual({ status: "APPROVED" });
  });
});

describe("chat booking", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpWhatsApp();
  });

  it("asks language and consent first, and records it", async () => {
    const p = phoneOf(f);
    await p.say("Hi");
    expect(p.choices().map((c) => c.id)).toEqual(["lang:en", "lang:hi"]);
    await p.pick("lang:hi");
    expect(p.text()).toContain("गोपनीयता");
    await p.pick("agree");
    expect(p.choices().map((c) => c.id)).toContain("menu:book");
    const rows = await sql(
      `select c.purpose, c.granted, c.source from public.consents c
       join public.contacts k on k.id = c.contact_id where k.phone = $1`,
      [`+${p.phone}`],
    );
    expect(rows).toEqual([{ purpose: "utility", granted: true, source: "whatsapp" }]);
  });

  it("goes no further without consent", async () => {
    const p = phoneOf(f);
    await p.say("Hi");
    await p.pick("lang:en");
    await p.pick("decline");
    expect(p.text()).toContain("please call the clinic");
  });

  it("books a new patient, then moves and cancels the appointment", async () => {
    const p = phoneOf(f);
    await p.join();
    await toConfirm(p, "Sunita");
    expect((await appointments(f)).at(-1)).toMatchObject({ status: "held", source: "whatsapp" });
    await p.pick("ok");
    expect(p.text()).toContain("Your appointment is booked.");
    const first = (await appointments(f)).at(-1)!;
    expect(first.status).toBe("booked");

    await p.say("menu");
    await p.pick("menu:mine");
    await p.pick("appt:");
    await p.pick("resched:");
    await p.pick("date:", 3);
    await p.pick("time:", 1);
    await p.pick("ok");
    expect(p.text()).toContain("has been moved");
    const moved = await appointments(f);
    expect(moved.find((a) => a.id === first.id)!.status).toBe("rescheduled");

    await p.say("menu");
    await p.pick("menu:mine");
    await p.pick("appt:");
    await p.pick("cancel:");
    await p.pick("cancelyes:");
    expect(p.text()).toContain("cancelled");
    expect((await appointments(f)).at(-1)!.status).toBe("cancelled");
  });

  it("offers fresh times when the chosen one has just gone", async () => {
    const first = phoneOf(f);
    const second = phoneOf(f);
    for (const p of [first, second]) {
      await p.join();
      await p.pick("menu:book");
      await p.say("Racer");
      await p.pick("age:adult");
      await p.pick("relation:self");
      await p.pick("date:", 4);
    }
    const time = first.choices()[0]!.id;
    await first.tap(time);
    await second.tap(time);
    expect(second.text()).toContain("just taken");
    expect(second.choices().map((c) => c.id)).not.toContain(time);
  });

  it("releases the held time when the patient taps Change", async () => {
    const p = phoneOf(f);
    await p.join();
    await toConfirm(p, "Changer");
    const held = (await appointments(f)).at(-1)!;
    await p.pick("change");
    expect((await appointments(f)).find((a) => a.id === held.id)!.status).toBe("cancelled");
    expect(p.choices()[0]!.id).toMatch(/^date:/);
  });

  it("requires a guardian for a child", async () => {
    const p = phoneOf(f);
    await p.join();
    await p.pick("menu:book");
    await p.say("Chintu");
    await p.pick("age:child");
    await p.pick("relation:child");
    await p.pick("guard:yes");
    const rows = await sql(
      `select c.purpose from public.consents c join public.patients x on x.id = c.patient_id
       where x.name = 'Chintu' and c.clinic_id = $1`,
      [f.clinic],
    );
    expect(rows).toEqual([{ purpose: "guardian" }]);
  });

  it("refuses an old button and another person's appointment", async () => {
    const owner = phoneOf(f);
    await owner.join();
    await toConfirm(owner, "Private");
    await owner.pick("ok");
    const theirs = (await appointments(f)).at(-1)!.id;

    const other = phoneOf(f);
    await other.join();
    await other.tap(`cancelyes:${theirs}`);
    expect(other.text()).toContain("expired");
    await other.say("menu");
    await other.pick("menu:mine");
    expect(other.text()).toContain("no upcoming");
    expect((await appointments(f)).at(-1)!.status).toBe("booked");
  });

  it("warns about files once and keeps none of them", async () => {
    const p = phoneOf(f);
    await p.join();
    const image = { type: "image", image: { id: "secret-media-id", caption: "my report" } };
    await p.send(image);
    expect(p.text()).toContain("don't share medical details");
    expect(await p.send(image)).toEqual([]);
    const rows = await sql(
      "select 1 from public.webhook_events where payload::text like '%secret-media-id%' or payload::text like '%my report%'",
    );
    expect(rows).toEqual([]);
  });

  it("goes quiet for staff until handed back", async () => {
    const p = phoneOf(f);
    await p.join();
    await p.say("human");
    expect(p.text()).toContain("staff will reply");
    expect(await p.say("hello?")).toEqual([]);
    const { data } = await f.owner.client.from("conversations").select("id").eq("mode", "human");
    expect((await f.owner.client.rpc("hand_back", { p_conversation: data![0]!.id })).error).toBeNull();
    await p.say("menu");
    expect(p.choices().map((c) => c.id)).toContain("menu:book");
  });

  it("stops on STOP and cancels what was waiting to be sent", async () => {
    const p = phoneOf(f);
    await p.join();
    const [conversation] = await sql<{ id: string }>(
      `select c.id from public.conversations c join public.contacts k on k.id = c.contact_id where k.phone = $1`,
      [`+${p.phone}`],
    );
    await sql(
      `insert into public.messages (clinic_id, conversation_id, direction, payload, status, business_initiated, next_attempt_at)
       values ($1, $2, 'out', '{"type":"template"}', 'queued', true, now() + interval '1 hour')`,
      [f.clinic, conversation!.id],
    );
    await p.say("बंद");
    const [waiting] = await sql(
      "select status from public.messages where conversation_id = $1 and business_initiated",
      [conversation!.id],
    );
    expect(waiting).toEqual({ status: "cancelled" });
  });

  it("sends only templates after 24 hours, and never resends an unsure one", async () => {
    const p = phoneOf(f);
    const [first] = await p.say("Hi");
    const add = (status: string, extra: string) =>
      sql<{ id: string }>(
        `insert into public.messages (clinic_id, conversation_id, direction, payload, status, locked_until)
         select clinic_id, conversation_id, 'out', '{"type":"text","text":{"body":"x"}}', '${status}', ${extra}
         from public.messages where id = $1 returning id`,
        [first!.id],
      );
    const [stuck] = await add("sending", "now() - interval '1 minute'");
    await sql(
      `update public.conversations set last_inbound_at = now() - interval '25 hours'
       where id = (select conversation_id from public.messages where id = $1)`,
      [first!.id],
    );
    // Scheduled for tomorrow: it must not hold back what is due now.
    const [scheduled] = await add("queued", "null");
    await sql("update public.messages set next_attempt_at = now() + interval '1 day' where id = $1", [
      scheduled!.id,
    ]);
    const [late] = await add("queued", "null");
    await sendDue(admin);
    const rows = await sql<{ status: string; error_code: string | null }>(
      "select status, error_code from public.messages where id in ($1, $2) order by id",
      [stuck!.id, late!.id],
    );
    expect(rows).toEqual([
      { status: "unknown", error_code: null },
      { status: "failed", error_code: "131047" },
    ]);
  });
});

describe("booking form", () => {
  it("takes a patient from doctor to a confirmed appointment", async () => {
    const f = await setUpWhatsApp();
    await sql("update public.whatsapp_accounts set flow_id = '123' where clinic_id = $1", [f.clinic]);
    const p = phoneOf(f);
    await p.join();
    await p.pick("menu:book");
    await p.say("Form User");
    await p.pick("age:adult");
    const [sent] = await p.pick("relation:self");
    const action = (sent!.payload as unknown as { interactive: { action: { parameters: { flow_token: string } } } })
      .interactive.action.parameters;
    const flow_token = action.flow_token;
    const step = async (screen: string, data: object) =>
      (await handleFlow(admin, { action: "data_exchange", screen, flow_token, data })) as {
        screen: string;
        data: Record<string, never>;
      };

    expect(await handleFlow(admin, { action: "ping" })).toEqual({ data: { status: "active" } });
    const start = (await handleFlow(admin, { action: "INIT", flow_token })) as { data: { choices: Choice[] } };
    const choice = start.data.choices[0]!.id;
    const dates = await step("BRANCH_DOCTOR", { choice });
    const date = (dates.data.dates as unknown as Choice[])[2]!.id;
    const times = await step("DATE", { choice, date });
    const slot = (times.data.times as unknown as Choice[])[0]!.id;
    const summary = await step("SLOT", { choice, date, start: slot });
    expect(summary.screen).toBe("CONFIRM");
    // Back, and the same time again.
    expect((await step("SLOT", { choice, date, start: slot })).screen).toBe("CONFIRM");
    const again = await step("SLOT", { choice, date, start: slot });
    const done = await step("CONFIRM", { choice, hold_id: again.data.hold_id });
    expect(done.screen).toBe("SUCCESS");
    expect((await appointments(f)).at(-1)!.status).toBe("booked");

    await p.send({
      type: "interactive",
      interactive: { type: "nfm_reply", nfm_reply: { response_json: JSON.stringify({ appointment_id: again.data.hold_id }) } },
    });
    expect(p.text()).toContain("Your appointment is booked.");
  });

  it("refuses a forged token", async () => {
    await expect(handleFlow(admin, { action: "INIT", flow_token: "forged.token" })).rejects.toThrow();
  });
});

describe("tenant isolation for messaging", () => {
  let a: Fixture;
  let b: Fixture;
  beforeAll(async () => {
    a = await setUpWhatsApp();
    b = await setUpWhatsApp();
    await phoneOf(a).join();
    await phoneOf(b).join();
    await sql(
      "insert into public.templates (clinic_id, name, language, category) values ($1,'t','en','UTILITY'), ($2,'t','en','UTILITY')",
      [a.clinic, b.clinic],
    );
  });

  it.each(["whatsapp_accounts", "templates", "conversations", "messages"] as const)(
    "shows only the owner's own %s",
    async (table) => {
      const { data, error } = await a.owner.client.from(table).select("clinic_id");
      expect(error).toBeNull();
      expect(data!.length).toBeGreaterThan(0);
      expect(data!.filter((row) => row.clinic_id !== a.clinic)).toEqual([]);
    },
  );

  it("keeps tokens, events and the queues from every signed-in user", async () => {
    for (const table of ["whatsapp_secrets", "webhook_events"] as const) {
      expect((await a.owner.client.from(table).select("*")).error?.code).toBe("42501");
    }
    const attempts = await Promise.all([
      a.owner.client.rpc("claim_messages", { p_limit: 1 }),
      a.owner.client.rpc("claim_events", { p_limit: 1 }),
      a.owner.client.from("messages").insert({ clinic_id: a.clinic, conversation_id: a.clinic, direction: "out", payload: {}, status: "queued" }),
    ]);
    for (const r of attempts) expect(r.error?.code).toBe("42501");
  });

  it("hides chats from doctors, and one clinic cannot hand back another's", async () => {
    const doctor = await addStaff(a.owner.id, a.clinic, "doctor");
    expect((await doctor.client.from("messages").select("id")).data).toEqual([]);
    const theirs = await sql<{ id: string }>("select id from public.conversations where clinic_id = $1", [b.clinic]);
    const result = await a.owner.client.rpc("hand_back", { p_conversation: theirs[0]!.id });
    expect(result.error?.message).toBe("FORBIDDEN");
  });

  it("will not link one number to two clinics", async () => {
    await expect(
      connectAccount(admin, { clinicId: b.clinic, wabaId: a.number, phoneNumberId: a.number, token: "x", register: false }),
    ).rejects.toThrow("another clinic");
  });
});
