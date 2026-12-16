import { randomUUID } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as razorpayWebhook } from "@/app/api/webhooks/razorpay/[publicId]/route";
import { accountOf, saveKeys } from "@/features/payments/service";
import { drain } from "@/features/whatsapp/worker";
import { hmacHex } from "@/lib/crypto";
import { createLink, createRefund, referenceOf } from "@/lib/razorpay/client";
import { phoneOf, setUpWhatsApp, type Fixture, type Phone } from "./chat";
import { addStaff, admin, createPlatformAdmin, sql } from "./helpers";

// after() needs a running Next server; the tests drain the queue themselves.
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: () => {} }));

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
beforeAll(async () => {
  platform = await createPlatformAdmin();
});
afterEach(() => vi.unstubAllGlobals());

const SECRET = "whsec-test-secret";

/** A clinic taking simulated payments. */
async function payingClinic(mode: "clinic" | "optional" | "required") {
  const f = await setUpWhatsApp(platform);
  await saveKeys(admin, f.clinic, f.owner.id, {
    keyId: "simulator",
    keySecret: SECRET,
    webhookSecret: SECRET,
    mode: "simulator",
  });
  const saved = await f.owner.client.rpc("save_pay_mode", { p_clinic: f.clinic, p_mode: mode });
  if (saved.error) throw saved.error;
  const [account] = await sql<{ public_id: string }>(
    "select public_id from public.razorpay_accounts where clinic_id = $1",
    [f.clinic],
  );
  return { ...f, publicId: account!.public_id };
}
type Paying = Awaited<ReturnType<typeof payingClinic>>;

/** Books by chat as far as the Confirm tap. */
async function chatBooks(f: Fixture, name: string, date = 2) {
  const p = phoneOf(f);
  await p.join();
  await p.pick("menu:book");
  await p.say(name);
  await p.pick("age:adult");
  await p.pick("relation:self");
  await p.pick("date:", date);
  await p.pick("time:");
  await p.pick("ok");
  return p;
}

type Payment = {
  id: string;
  status: string;
  amount_paise: number;
  method: string;
  receipt_no: number | null;
  attention: string | null;
  appointment_id: string;
  link_url: string | null;
  razorpay_payment_id: string | null;
};
const payments = (clinic: string) =>
  sql<Payment>("select * from public.payments where clinic_id = $1 order by created_at", [clinic]);
const statusOf = async (appointment: string) =>
  (await sql<{ status: string }>("select status from public.appointments where id = $1", [appointment]))[0]!.status;
const refunds = (clinic: string) =>
  sql<{ status: string; amount_paise: number }>(
    "select status, amount_paise from public.refunds where clinic_id = $1 order by created_at",
    [clinic],
  );

const post = (f: Paying, body: string, signature = hmacHex(SECRET, body), eventId = `evt_${randomUUID()}`) =>
  razorpayWebhook(
    new Request("http://localhost/api/webhooks/razorpay", {
      method: "POST",
      body,
      headers: { "x-razorpay-signature": signature, "x-razorpay-event-id": eventId },
    }),
    { params: Promise.resolve({ publicId: f.publicId }) },
  );

const paidEvent = (p: Payment, amount = p.amount_paise, rzp = `pay_${randomUUID()}`) =>
  JSON.stringify({
    event: "payment_link.paid",
    payload: {
      payment_link: { entity: { id: `plink_sim_${referenceOf(p.id)}`, reference_id: referenceOf(p.id) } },
      payment: { entity: { id: rzp, amount, contact: "+919999999999" } },
    },
  });

/** Razorpay reports the payment; returns what the patient was then sent. */
async function pay(f: Paying, p: Payment, patient?: Phone, body = paidEvent(p)) {
  expect((await post(f, body)).status).toBe(200);
  if (patient) await patient.say("thanks");
  else await drain(admin);
}

const kindsSent = async (clinic: string) =>
  (
    await sql<{ kind: string }>(
      "select kind from public.messages where clinic_id = $1 and kind is not null order by id",
      [clinic],
    )
  ).map((m) => m.kind);

describe("payment required to confirm", () => {
  let f: Paying;
  beforeAll(async () => {
    f = await payingClinic("required");
  });

  it("holds the place until the money arrives, once", async () => {
    const p = await chatBooks(f, "Meera");
    expect(p.text()).toContain("To confirm your booking, pay");
    const [payment] = await payments(f.clinic);
    expect(payment).toMatchObject({ status: "created", amount_paise: 30000 });
    expect(p.text()).toContain(payment!.link_url);
    expect(await statusOf(payment!.appointment_id)).toBe("held");

    const body = paidEvent(payment!);
    const eventId = `evt_${randomUUID()}`;
    await post(f, body, hmacHex(SECRET, body), eventId);
    await post(f, body, hmacHex(SECRET, body), eventId);
    await drain(admin);
    await drain(admin);

    expect(await statusOf(payment!.appointment_id)).toBe("booked");
    expect((await payments(f.clinic))[0]).toMatchObject({ status: "paid", receipt_no: 1, attention: null });
    const kinds = await kindsSent(f.clinic);
    expect(kinds.filter((k) => k === "receipt")).toHaveLength(1);
    expect(kinds.filter((k) => k === "confirmation")).toHaveLength(1);
    // Only ids and amounts are kept, not the payer's details.
    const [event] = await sql<{ payload: object }>(
      "select payload from public.webhook_events where provider = 'razorpay' and clinic_id = $1",
      [f.clinic],
    );
    expect(JSON.stringify(event!.payload)).not.toContain("999999");
  });

  it("refuses a forged or unsigned webhook", async () => {
    const [payment] = await payments(f.clinic);
    const body = paidEvent(payment!);
    expect((await post(f, body, hmacHex("someone else", body))).status).toBe(401);
    expect((await post(f, `${body} `, hmacHex(SECRET, body))).status).toBe(401);
    expect((await post({ ...f, publicId: randomUUID() }, body)).status).toBe(401);
  });

  const lapse = (appointment: string) =>
    sql("update public.appointments set status = 'expired', hold_expires_at = null where id = $1", [appointment]);

  it("still books a late payment if the place is free", async () => {
    await chatBooks(f, "Late", 3);
    const payment = (await payments(f.clinic)).at(-1)!;
    await lapse(payment.appointment_id);
    await pay(f, payment);
    expect(await statusOf(payment.appointment_id)).toBe("booked");
    expect((await payments(f.clinic)).at(-1)).toMatchObject({ status: "paid", attention: null });
  });

  it("flags a late payment whose place was taken, and moves no money", async () => {
    await chatBooks(f, "Slow", 4);
    const slow = (await payments(f.clinic)).at(-1)!;
    await lapse(slow.appointment_id);
    await chatBooks(f, "Quick", 4);
    await pay(f, slow);
    expect(await statusOf(slow.appointment_id)).toBe("expired");
    expect((await payments(f.clinic)).find((x) => x.id === slow.id)).toMatchObject({
      status: "paid",
      attention: "slot_gone",
    });
    expect(await refunds(f.clinic)).toEqual([]);
  });

  it("ignores a charge that is not ours", async () => {
    const [payment] = await payments(f.clinic);
    await pay(f, payment!, undefined, paidEvent({ ...payment!, id: randomUUID() }));
    const [stuck] = await sql<{ n: string }>(
      "select count(*) as n from public.webhook_events where clinic_id = $1 and processed_at is null",
      [f.clinic],
    );
    expect(stuck!.n).toBe("0");
  });
});

describe("paying is optional", () => {
  it("books at once and offers a link", async () => {
    const f = await payingClinic("optional");
    const p = await chatBooks(f, "Omar");
    expect(p.text()).toContain("Your appointment is booked.");
    expect(p.text()).toContain("You can pay");
    expect(await statusOf((await payments(f.clinic))[0]!.appointment_id)).toBe("booked");
  });
});

describe("desk", () => {
  let f: Paying;
  let appointment: string;
  beforeAll(async () => {
    f = await payingClinic("clinic");
    const p = await chatBooks(f, "Devi");
    expect(p.text()).not.toContain("pay");
    const [row] = await sql<{ id: string }>("select id from public.appointments where clinic_id = $1", [f.clinic]);
    appointment = row!.id;
  });

  const take = (amount: number, method = "cash") =>
    f.owner.client.rpc("record_desk_payment", { p_appointment: appointment, p_method: method, p_amount: amount });
  const link = () => f.owner.client.rpc("request_payment_link", { p_appointment: appointment });

  it("sends a link, and cancels it when cash is taken instead", async () => {
    expect((await link()).error).toBeNull();
    await drain(admin);
    await drain(admin);
    expect((await payments(f.clinic))[0]!.link_url).toContain("/dev/pay/");
    expect(await kindsSent(f.clinic)).toContain("paylink");

    expect((await take(40000)).error?.message).toBe("BAD_AMOUNT");
    expect((await take(10000)).error).toBeNull();
    await drain(admin);
    const [online, cash] = await payments(f.clinic);
    expect(online!.status).toBe("cancelled");
    expect(cash).toMatchObject({ status: "paid", method: "cash", receipt_no: 1 });
  });

  it("refunds only what was paid, only with permission", async () => {
    const cash = (await payments(f.clinic))[1]!;
    const receptionist = await addStaff(f.owner.id, f.clinic, "receptionist");
    const refund = (client: typeof receptionist.client, amount: number) =>
      client.rpc("request_refund", { p_payment: cash.id, p_amount: amount });

    expect((await refund(receptionist.client, 100)).error?.message).toBe("FORBIDDEN");
    await sql("update public.memberships set can_refund = true where id = $1", [receptionist.membershipId]);
    expect((await refund(receptionist.client, 4000)).error).toBeNull();
    expect((await refund(f.owner.client, 7000)).error?.message).toBe("BAD_AMOUNT");
    expect(await refunds(f.clinic)).toEqual([{ status: "processed", amount_paise: 4000 }]);
  });

  it("refunds an online payment through Razorpay, and records refunds made there", async () => {
    expect((await link()).error).toBeNull();
    await drain(admin);
    const online = (await payments(f.clinic)).at(-1)!;
    expect(online.amount_paise).toBe(24000);
    await pay(f, online);
    const paid = (await payments(f.clinic)).at(-1)!;

    await f.owner.client.rpc("request_refund", { p_payment: paid.id, p_amount: 5000 });
    await drain(admin);
    expect((await refunds(f.clinic)).at(-1)).toEqual({ status: "processed", amount_paise: 5000 });

    const refundId = `rfnd_${randomUUID()}`;
    const fromRazorpay = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { id: refundId, payment_id: paid.razorpay_payment_id, amount: 1000 } } },
    });
    await pay(f, paid, undefined, fromRazorpay);
    await pay(f, paid, undefined, fromRazorpay);
    expect((await refunds(f.clinic)).map((r) => r.amount_paise)).toEqual([4000, 5000, 1000]);
  });

  it("moves the money with a rescheduled appointment", async () => {
    const [from] = await sql<{ doctor_id: string; branch_id: string; start_at: Date }>(
      "select doctor_id, branch_id, start_at from public.appointments where id = $1",
      [appointment],
    );
    const moved = await f.owner.client.rpc("reschedule_appointment", {
      p_id: appointment,
      p_doctor: from!.doctor_id,
      p_branch: from!.branch_id,
      p_start: new Date(from!.start_at.getTime() + 86_400_000).toISOString(),
    });
    expect(moved.error).toBeNull();
    appointment = moved.data!;
    expect(new Set((await payments(f.clinic)).map((r) => r.appointment_id))).toEqual(new Set([appointment]));
  });

  it("flags money still held when the appointment is cancelled", async () => {
    const cancelled = await f.owner.client.rpc("set_appointment_status", { p_id: appointment, p_status: "cancelled" });
    expect(cancelled.error).toBeNull();
    const rows = await payments(f.clinic);
    expect(rows.filter((r) => r.attention === "refund_due")).toHaveLength(2);
  });

  it("keeps one clinic's money and keys from another", async () => {
    const other = await payingClinic("clinic");
    const paid = (await payments(f.clinic)).find((r) => r.status === "paid")!;
    for (const table of ["payments", "refunds", "razorpay_accounts"] as const) {
      const { data } = await other.owner.client.from(table).select("clinic_id").eq("clinic_id", f.clinic);
      expect(data).toEqual([]);
    }
    expect((await f.owner.client.from("razorpay_secrets").select("*")).error).not.toBeNull();
    const tries = await Promise.all([
      other.owner.client.rpc("record_desk_payment", { p_appointment: appointment, p_method: "cash", p_amount: 100 }),
      other.owner.client.rpc("request_payment_link", { p_appointment: appointment }),
      other.owner.client.rpc("request_refund", { p_payment: paid.id, p_amount: 100 }),
      other.owner.client.rpc("resolve_payment", { p_payment: paid.id }),
      other.owner.client.rpc("save_pay_mode", { p_clinic: f.clinic, p_mode: "required" }),
    ]);
    for (const result of tries) expect(result.error?.message).toBe("FORBIDDEN");
    // A webhook signed by the other clinic cannot settle this one's payment.
    const before = await payments(f.clinic);
    await pay(other, paid, undefined, paidEvent(paid, 1));
    expect(await payments(f.clinic)).toEqual(before);
    expect((await accountOf(admin, other.clinic))!.keyId).toBe("simulator");
  });
});

describe("Razorpay requests", () => {
  const account = { keyId: "rzp_test_abc", keySecret: "secret123", mode: "test" };
  const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });

  it("creates a link without giving Razorpay patient details, and repeats safely", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return init.method === "POST"
        ? reply(400, { error: { description: "reference ID already attempted" } })
        : reply(200, { payment_links: [{ id: "plink_1", short_url: "https://rzp.io/i/x" }] });
    });
    const id = randomUUID();
    const link = await createLink(account, { paymentId: id, amountPaise: 30000, description: "Visit", expiresAt: new Date() });
    expect(link).toEqual({ id: "plink_1", url: "https://rzp.io/i/x" });
    const sent = JSON.parse(String(calls[0]!.init.body));
    expect(sent).toMatchObject({ amount: 30000, reference_id: referenceOf(id), notify: { sms: false, email: false } });
    expect(sent).not.toHaveProperty("customer");
  });

  it("refunds with an idempotency key, and keeps trying only what may succeed", async () => {
    let headers: Record<string, string> = {};
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      headers = init.headers as Record<string, string>;
      return reply(502, {});
    });
    const key = randomUUID();
    await expect(createRefund(account, "pay_1", 100, key)).rejects.toMatchObject({ retry: true });
    expect(headers["X-Refund-Idempotency"]).toBe(key);

    vi.stubGlobal("fetch", async () => reply(400, { error: { description: "no" } }));
    await expect(createRefund(account, "pay_1", 100, key)).rejects.toMatchObject({ retry: false });
  });
});
