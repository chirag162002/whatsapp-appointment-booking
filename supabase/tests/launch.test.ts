import { beforeAll, describe, expect, it } from "vitest";
import { drain } from "@/features/whatsapp/worker";
import { contentSecurityPolicy } from "@/lib/csp";
import { phoneOf, setUpWhatsApp, type Fixture } from "./chat";
import { addStaff, admin, anon, createPlatformAdmin, createUser, signIn, sql } from "./helpers";
import { enrol, totp } from "./totp";

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
let f: Fixture;
beforeAll(async () => {
  platform = await createPlatformAdmin();
  f = await setUpWhatsApp(platform);
});

describe("two-step sign-in", () => {
  it("makes codes that match RFC 6238", () => {
    expect(totp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000)).toBe("287082");
  });

  it("gives a platform admin nothing until the second step", async () => {
    const user = await createUser();
    await admin.from("platform_admins").insert({ user_id: user.id }).throwOnError();
    const client = await signIn(user.email);
    expect((await client.rpc("platform_clinics")).error?.message).toBe("FORBIDDEN");
    expect((await client.from("clinics").select("id").eq("id", f.clinic)).data).toEqual([]);
    await enrol(client.auth.mfa);
    expect((await client.rpc("platform_clinics")).error).toBeNull();
  });

  it("refuses a password alone once it is turned on", async () => {
    const owner = await addStaff(f.owner.id, f.clinic, "owner");
    await enrol(owner.client.auth.mfa);
    const passwordOnly = await signIn(owner.email);
    const read = await passwordOnly.from("patients").select("id").eq("clinic_id", f.clinic);
    const write = await passwordOnly.rpc("save_pay_mode", { p_clinic: f.clinic, p_mode: "clinic" });
    for (const result of [read, write]) expect(result.error?.message).toBe("MFA_REQUIRED");
    expect((await owner.client.from("patients").select("id").eq("clinic_id", f.clinic)).error).toBeNull();
  });
});

describe("privacy requests", () => {
  const contactOf = async (phone: string) =>
    (await sql<{ id: string }>("select id from public.contacts where clinic_id = $1 and phone = $2", [f.clinic, `+${phone}`]))[0]!.id;

  async function request(type: "access" | "deletion") {
    const p = phoneOf(f);
    await p.join();
    await p.pick("menu:book");
    await p.say("Zubin");
    await p.pick("age:adult");
    await p.pick("relation:self");
    await p.pick("date:", 2);
    await p.pick("time:");
    await p.pick("ok");
    const contact = await contactOf(p.phone);
    const added = await f.owner.client.rpc("add_data_request", { p_contact: contact, p_type: type });
    expect(added.error).toBeNull();
    const [row] = await sql<{ id: string; days: number }>(
      "select id, round(extract(epoch from due_at - created_at) / 86400) as days from public.data_requests where contact_id = $1",
      [contact],
    );
    expect(Number(row!.days)).toBe(30);
    return { contact, id: row!.id, phone: p.phone };
  }

  it("hands over everything held about a number", async () => {
    const r = await request("access");
    const { data, error } = await f.owner.client.rpc("export_contact_data", { p_id: r.id });
    expect(error).toBeNull();
    expect(data).toMatchObject({ contact: { phone: `+${r.phone}` }, patients: [{ name: "Zubin" }] });
    expect(JSON.stringify(data)).toContain("Your appointment is booked.");
    // Only deletion requests erase.
    expect((await f.owner.client.rpc("erase_contact", { p_id: r.id })).error?.message).toBe("BAD_STATUS_CHANGE");
  });

  it("erases who they were and keeps the records without a name", async () => {
    const r = await request("deletion");
    const erase = () => f.owner.client.rpc("erase_contact", { p_id: r.id });
    expect((await erase()).error?.message).toBe("HAS_UPCOMING");
    await sql(
      `update public.appointments a set status = 'cancelled' from public.patients p
       where p.id = a.patient_id and p.contact_id = $1`,
      [r.contact],
    );
    await drain(admin);
    expect((await erase()).error).toBeNull();

    const [left] = await sql<Record<string, unknown>>(
      `select k.phone, k.wa_user_id, p.name,
         (select count(*)::int from public.messages m join public.conversations c on c.id = m.conversation_id
          where c.contact_id = k.id) as messages,
         (select count(*)::int from public.webhook_events where clinic_id = k.clinic_id and sender like '%' || $2) as events,
         (select count(*)::int from public.appointments where patient_id = p.id) as appointments
       from public.contacts k join public.patients p on p.contact_id = k.id where k.id = $1`,
      [r.contact, r.phone],
    );
    expect(left).toEqual({
      phone: null, wa_user_id: `erased:${r.contact}`, name: "Erased", messages: 0, events: 0, appointments: 1,
    });
  });

  it("is the clinic's own, and only the owner handles it", async () => {
    const [mine] = await sql<{ id: string; contact_id: string }>(
      "select id, contact_id from public.data_requests where clinic_id = $1 limit 1",
      [f.clinic],
    );
    const other = await setUpWhatsApp(platform);
    const receptionist = await addStaff(f.owner.id, f.clinic, "receptionist");
    expect((await other.owner.client.from("data_requests").select("id").eq("clinic_id", f.clinic)).data).toEqual([]);
    expect((await anon().from("data_requests").select("id")).error).not.toBeNull();
    const tries = await Promise.all([
      other.owner.client.rpc("add_data_request", { p_contact: mine!.contact_id, p_type: "access" }),
      other.owner.client.rpc("export_contact_data", { p_id: mine!.id }),
      other.owner.client.rpc("erase_contact", { p_id: mine!.id }),
      receptionist.client.rpc("export_contact_data", { p_id: mine!.id }),
      receptionist.client.rpc("close_data_request", { p_id: mine!.id, p_status: "done" }),
    ]);
    for (const result of tries) expect(result.error?.message).toBe("FORBIDDEN");
  });
});

describe("retention", () => {
  it("drops old chats and webhook bodies, and keeps recent ones", async () => {
    const p = phoneOf(f);
    await p.join();
    const count = async () =>
      (
        await sql<{ messages: number; bodies: number; events: number }>(
          `select
             (select count(*)::int from public.messages where clinic_id = $1) as messages,
             (select count(*)::int from public.webhook_events where clinic_id = $1 and payload - 'type' <> '{}') as bodies,
             (select count(*)::int from public.webhook_events where clinic_id = $1) as events`,
          [f.clinic],
        )
      )[0]!;
    // Run inside a transaction that is rolled back, so other tests keep their rows.
    const after = async (days: number) => {
      const [row] = await sql<{ r: { messages: number; bodies: number; events: number } }>(
        `select public_test.retention($1, $2) as r`,
        [f.clinic, days],
      );
      return row!.r;
    };
    await sql(`
      create schema if not exists public_test;
      create or replace function public_test.retention(p_clinic uuid, p_days int) returns jsonb
      language plpgsql as $$
      declare v jsonb;
      begin
        begin
          perform app.apply_retention(now() + make_interval(days => p_days));
          v := jsonb_build_object(
            'messages', (select count(*) from public.messages where clinic_id = p_clinic),
            'bodies', (select count(*) from public.webhook_events where clinic_id = p_clinic and payload - 'type' <> '{}'),
            'events', (select count(*) from public.webhook_events where clinic_id = p_clinic));
          raise exception using errcode = 'P0001', message = 'undo';
        exception when raise_exception then
          return v;
        end;
      end $$;`);
    const now = await count();
    expect(await after(1)).toEqual(now);
    expect(await after(40)).toEqual({ ...now, bodies: 0 });
    expect(await after(400)).toEqual({ messages: 0, bodies: 0, events: 0 });
    expect(await count()).toEqual(now);
    await sql("drop schema public_test cascade");
  });
});

describe("content security policy", () => {
  it("runs only nonced scripts and cannot be framed", () => {
    const policy = contentSecurityPolicy("abc", false);
    expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toContain("unsafe-eval");
  });
});
