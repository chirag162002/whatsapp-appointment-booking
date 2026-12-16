// A connected clinic and a patient's phone, for tests that chat with the bot.
import { randomInt, randomUUID } from "node:crypto";
import { connectAccount } from "@/features/whatsapp/connect";
import { storeWebhook } from "@/features/whatsapp/webhook";
import { drain } from "@/features/whatsapp/worker";
import { admin, createPlatformAdmin, setUpClinic, sql } from "./helpers";

export type Fixture = Awaited<ReturnType<typeof setUpWhatsApp>>;
type Sent = { id: number; body: string; status: string; payload: Record<string, never> };
export type Choice = { id: string; title: string };


/** A clinic with a connected number, open every day from nine to twelve. */
export async function setUpWhatsApp(platform: Awaited<ReturnType<typeof createPlatformAdmin>>) {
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

export const webhook = (f: Fixture, value: object, field = "messages") =>
  JSON.stringify({
    entry: [{ id: f.number, changes: [{ field, value: { metadata: { phone_number_id: f.number }, ...value } }] }],
  });

/** One patient's phone. Each call returns what the bot sent back. */
export function phoneOf(f: Fixture) {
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
export type Phone = ReturnType<typeof phoneOf>;

