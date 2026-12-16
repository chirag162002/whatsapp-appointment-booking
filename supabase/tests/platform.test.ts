import { beforeAll, describe, expect, it } from "vitest";
import { GET as healthCheck } from "@/app/api/health/route";
import { estimatedPaise } from "@/features/platform/usage";
import { drain } from "@/features/whatsapp/worker";
import { addDays, istToIso, todayIst } from "@/lib/time";
import { phoneOf, setUpWhatsApp, type Fixture } from "./chat";
import { addStaff, admin, createPlatformAdmin, sql } from "./helpers";

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
let f: Fixture;
beforeAll(async () => {
  platform = await createPlatformAdmin();
  f = await setUpWhatsApp(platform);
});

const today = todayIst();

describe("clinic reports", () => {
  const visit = (day: string, time: string, status: string, source = "phone", seat = 1) =>
    sql<{ id: string }>(
      `insert into public.appointments (clinic_id, branch_id, doctor_id, service_id, patient_id,
         start_at, end_at, block_end_at, mode, seat, status, source, fee_paise)
       values ($1, $2, $3, $4, $5, $6, $6::timestamptz + interval '30 min',
         $6::timestamptz + interval '30 min', 'slot', $7, $8, $9, 30000) returning id`,
      [f.clinic, f.branch, f.doctor, f.service, f.patient, istToIso(day, time), seat, status, source],
    ).then((r) => r[0]!.id);

  const report = async (from = today, to = today, client = f.owner.client) => {
    const { data, error } = await client.rpc("clinic_report", { p_clinic: f.clinic, p_from: from, p_to: to });
    if (error) throw error;
    return Object.fromEntries(data.map((r) => [`${r.section}:${r.label}`, r.value]));
  };

  beforeAll(async () => {
    const paid = await visit(today, "00:00", "completed", "walk_in");
    await visit(today, "09:00", "no_show");
    await visit(today, "09:30", "cancelled", "whatsapp");
    await visit(today, "10:00", "expired");
    // Late evening in India is still the same day, though not in UTC.
    await visit(today, "23:00", "booked");
    await visit(addDays(today, 1), "00:00", "booked");

    const [payment] = await sql<{ id: string }>(
      `insert into public.payments (clinic_id, appointment_id, method, amount_paise, status, paid_at)
       values ($1, $2, 'cash', 30000, 'paid', now()) returning id`,
      [f.clinic, paid],
    );
    await sql(
      `insert into public.refunds (clinic_id, payment_id, amount_paise, status)
       values ($1, $2, 5000, 'processed'), ($1, $2, 100, 'failed')`,
      [f.clinic, payment!.id],
    );
  });

  it("counts one day in India", async () => {
    expect(await report()).toMatchObject({
      "total:bookings": 4,
      "total:completed": 1,
      "total:no_show": 1,
      "total:cancelled": 1,
      "money:received": 30000,
      "money:refunded": 5000,
      "method:cash": 30000,
      "source:walk_in": 1,
      "source:phone": 2,
      "source:whatsapp": 1,
      "hour:09": 1,
      "hour:23": 1,
      "doctor:Dr Rao": 4,
    });
    expect((await report(addDays(today, 1), addDays(today, 1)))["total:bookings"]).toBe(1);
  });

  it("is for this clinic's owner only", async () => {
    const receptionist = await addStaff(f.owner.id, f.clinic, "receptionist");
    const other = await setUpWhatsApp(platform);
    for (const client of [receptionist.client, other.owner.client, platform.client]) {
      await expect(report(today, today, client)).rejects.toMatchObject({ message: "FORBIDDEN" });
    }
  });
});

describe("platform", () => {
  const invoice = (amount = 99900, start = "2027-01-01") =>
    platform.client.rpc("create_invoice", {
      p_clinic: f.clinic,
      p_amount: amount,
      p_start: start,
      p_end: "2027-01-31",
      p_due: "2020-01-01",
    });
  const mine = async () => {
    const { data, error } = await platform.client.rpc("platform_clinics");
    if (error) throw error;
    return data.find((c) => c.id === f.clinic)!;
  };

  it("sets a plan, raises an invoice once per period and closes it once", async () => {
    const name = `Basic ${f.clinic}`;
    expect((await platform.client.rpc("save_plan", { p_name: name, p_price: 99900, p_period: "monthly" })).error).toBeNull();
    const plan = await platform.client.from("plans").select("id").eq("name", name).single();
    const set = await platform.client.rpc("set_subscription", { p_clinic: f.clinic, p_plan: plan.data!.id });
    expect(set.error).toBeNull();

    expect((await invoice()).error).toBeNull();
    expect((await invoice()).error?.message).toBe("ALREADY_INVOICED");
    expect(await mine()).toMatchObject({ plan: name, overdue: 1 });

    const { data } = await platform.client.from("invoices").select("id").eq("clinic_id", f.clinic).single();
    const close = () => platform.client.rpc("close_invoice", { p_id: data!.id, p_status: "paid" });
    expect((await close()).error).toBeNull();
    expect((await close()).error?.message).toBe("BAD_STATUS_CHANGE");
    expect((await mine()).overdue).toBe(0);
  });

  it("counts messages by price category", async () => {
    const p = phoneOf(f);
    await p.join();
    await drain(admin);
    const { data, error } = await platform.client.rpc("platform_usage", { p_month: today });
    expect(error).toBeNull();
    const rows = data!.filter((r) => r.clinic_id === f.clinic);
    expect(rows.find((r) => r.category === "service")!.messages).toBeGreaterThan(0);
    // 100 marketing messages at 0.86 rupees plus 18% GST.
    expect(estimatedPaise("marketing", 100)).toBe(10148);
  });

  it("shows health and a connection without any secret or patient detail", async () => {
    const health = await platform.client.rpc("platform_health");
    const connection = await platform.client.rpc("platform_connection", { p_clinic: f.clinic });
    expect(health.error).toBeNull();
    expect(health.data).toMatchObject({ waiting: expect.any(Object), jobs: expect.any(Array) });
    expect(connection.data).toMatchObject({ account: { status: "connected" } });
    expect(JSON.stringify([health.data, connection.data])).not.toMatch(/Asha|919\d{9}|ciphertext|token/i);
  });

  it("is closed to clinic staff", async () => {
    const c = f.owner.client;
    const calls = await Promise.all([
      c.rpc("platform_clinics"),
      c.rpc("platform_usage", { p_month: today }),
      c.rpc("platform_health"),
      c.rpc("platform_connection", { p_clinic: f.clinic }),
      c.rpc("save_plan", { p_name: "Free", p_price: 0, p_period: "monthly" }),
      c.rpc("set_subscription", { p_clinic: f.clinic, p_plan: f.clinic }),
      c.rpc("create_invoice", { p_clinic: f.clinic, p_amount: 1, p_start: today, p_end: today, p_due: today }),
      c.rpc("close_invoice", { p_id: f.clinic, p_status: "void" }),
    ]);
    for (const call of calls) expect(call.error?.message).toBe("FORBIDDEN");
    for (const table of ["plans", "subscriptions", "invoices"] as const) {
      expect((await c.from(table).select("*")).data).toEqual([]);
    }
  });

  it("answers an uptime check with no detail", async () => {
    const response = await healthCheck();
    expect(Object.keys(await response.json())).toEqual(["status"]);
    expect([200, 503]).toContain(response.status);
  });
});
