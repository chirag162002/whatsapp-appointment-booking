import { beforeAll, describe, expect, it } from "vitest";
import { MAX_UPCOMING } from "@/features/bot/bot";
import { phoneOf, setUpWhatsApp, type Fixture } from "./chat";
import { anon, createPlatformAdmin, sql } from "./helpers";

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
let a: Fixture;
let b: Fixture;

beforeAll(async () => {
  platform = await createPlatformAdmin();
  a = await setUpWhatsApp(platform);
  b = await setUpWhatsApp(platform);
});

describe("guardrails", () => {
  it("sends an emergency to 112, even before consent", async () => {
    const p = phoneOf(a);
    await p.say("URGENT chest pain");
    expect(p.text()).toContain("Call 112");
  });

  it("keeps nothing a patient typed in the saved event", async () => {
    const p = phoneOf(a);
    await p.say("I have a fever");
    const rows = await sql(
      "select 1 from public.webhook_events where clinic_id = $1 and payload::text like '%fever%'",
      [a.clinic],
    );
    expect(rows).toEqual([]);
  });

  it("stops one number filling the diary", async () => {
    const p = phoneOf(a);
    await p.join();
    const [contact] = await sql<{ id: string }>(
      "select id from public.contacts where clinic_id = $1 and phone = $2",
      [a.clinic, `+${p.phone}`],
    );
    const [patient] = await sql<{ id: string }>(
      "insert into public.patients (clinic_id, contact_id, name) values ($1, $2, 'Many') returning id",
      [a.clinic, contact!.id],
    );
    for (let day = 1; day <= MAX_UPCOMING; day++) {
      await sql(
        `insert into public.appointments (clinic_id, branch_id, doctor_id, service_id, patient_id,
           start_at, end_at, block_end_at, mode, seat, status, source, fee_paise)
         values ($1, $2, $3, $4, $5, now() + make_interval(days => $6), now() + make_interval(days => $6, mins => 15),
           now() + make_interval(days => $6, mins => 15), 'slot', 1, 'booked', 'phone', 30000)`,
        [a.clinic, a.branch, a.doctor, a.service, patient!.id, day + 20],
      );
    }
    await p.say("menu");
    await p.tap("menu:book");
    expect(p.text()).toContain("several upcoming appointments");
  });
});

describe("privacy contact", () => {
  it("is set by the owner of that clinic only, and shown publicly", async () => {
    const set = (clinic: string) =>
      a.owner.client.rpc("set_privacy_contact", { p_clinic: clinic, p_contact: "Asha, 98000 00000" });
    expect((await set(b.clinic)).error?.message).toBe("FORBIDDEN");
    expect((await set(a.clinic)).error).toBeNull();
    const [mine] = await sql<{ slug: string }>("select slug from public.clinics where id = $1", [a.clinic]);
    const [theirs] = await sql<{ privacy_contact: string }>(
      "select privacy_contact from public.clinics where id = $1",
      [b.clinic],
    );
    const shown = await anon().rpc("public_clinic", { p_slug: mine!.slug });
    expect(shown.data?.[0]?.privacy_contact).toBe("Asha, 98000 00000");
    expect(theirs!.privacy_contact).toBe("");
  });
});
