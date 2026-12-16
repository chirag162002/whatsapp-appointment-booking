import { beforeAll, describe, expect, it } from "vitest";
import { addStaff, admin, createClinic, createPlatformAdmin, sql } from "./helpers";

type Staff = Awaited<ReturnType<typeof addStaff>>;
type Fixture = Awaited<ReturnType<typeof setUpClinic>>;

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;

// A week from now, in the clinic's timezone.
const DATE = new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA", {
  timeZone: "Asia/Kolkata",
});
const WEEKDAY = new Date(`${DATE}T00:00:00Z`).getUTCDay();
const at = (time: string) => `${DATE}T${time}:00+05:30`;

async function insert<T extends object>(query: string, params: unknown[]) {
  const [row] = await sql<T>(query, params);
  return row!;
}

/** A clinic with one doctor at one branch, one service and one patient. */
async function setUpClinic() {
  const clinic = await createClinic(platform);
  const owner = await addStaff(platform.id, clinic, "owner");
  const id = async (query: string, params: unknown[]) =>
    (await insert<{ id: string }>(query, params)).id;

  const branch = await id(
    "insert into public.branches (clinic_id, name) values ($1, 'Main') returning id",
    [clinic],
  );
  const doctor = await id(
    "insert into public.doctors (clinic_id, display_name) values ($1, 'Dr Rao') returning id",
    [clinic],
  );
  const service = await id(
    "insert into public.services (clinic_id, name_en, fee_paise) values ($1, 'Consultation', 30000) returning id",
    [clinic],
  );
  await sql("insert into public.doctor_branches values ($1, $2, $3)", [clinic, doctor, branch]);
  await sql("insert into public.doctor_services values ($1, $2, $3, null)", [clinic, doctor, service]);
  const contact = await id(
    "insert into public.contacts (clinic_id, phone) values ($1, '+919800000001') returning id",
    [clinic],
  );
  const patient = await id(
    "insert into public.patients (clinic_id, contact_id, name) values ($1, $2, 'Asha') returning id",
    [clinic, contact],
  );
  return { clinic, owner, branch, doctor, service, patient };
}

function addSitting(f: Fixture, start: string, end: string, extra: Record<string, unknown>) {
  return f.owner.client.from("schedules").insert({
    clinic_id: f.clinic,
    doctor_id: f.doctor,
    branch_id: f.branch,
    weekday: WEEKDAY,
    start_time: start,
    end_time: end,
    ...extra,
  });
}

function book(f: Fixture, time: string, hold = false, client: Staff["client"] = admin) {
  return client.rpc("create_booking", {
    p_doctor: f.doctor,
    p_branch: f.branch,
    p_service: f.service,
    p_patient: f.patient,
    p_start: at(time),
    p_source: "whatsapp",
    p_hold: hold,
  });
}

async function free(f: Fixture) {
  const { data, error } = await f.owner.client.rpc("available_slots", {
    p_doctor: f.doctor,
    p_branch: f.branch,
    p_date: DATE,
  });
  if (error) throw error;
  return data.map((s) => [
    new Date(s.start_at).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" }).slice(0, 5),
    s.free,
  ]);
}

const outcomes = (results: { error: { message: string } | null }[]) => ({
  booked: results.filter((r) => !r.error).length,
  errors: [...new Set(results.flatMap((r) => (r.error ? [r.error.message] : [])))],
});

beforeAll(async () => {
  platform = await createPlatformAdmin();
});

describe("slots", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpClinic();
    await addSitting(f, "09:00", "10:00", { slot_min: 15, buffer_min: 5 });
  });

  it("lists slots that fit, with buffers", async () => {
    expect(await free(f)).toEqual([
      ["09:00", 1],
      ["09:20", 1],
      ["09:40", 1],
    ]);
  });

  it("rejects a time that is not a slot", async () => {
    expect((await book(f, "09:10")).error?.message).toBe("NOT_A_SLOT");
  });

  it("gives one seat to exactly one of 50 racers", async () => {
    const results = await Promise.all(Array.from({ length: 50 }, () => book(f, "09:00")));
    expect(outcomes(results)).toEqual({ booked: 1, errors: ["SLOT_TAKEN"] });
  });

  it("is enforced by the database even without the booking function", async () => {
    await expect(
      sql(
        `insert into public.appointments (clinic_id, branch_id, doctor_id, service_id, patient_id,
           mode, start_at, end_at, block_end_at, seat, status, source, fee_paise)
         values ($1,$2,$3,$4,$5,'slot',$6,$7,$7,1,'booked','phone',0)`,
        [f.clinic, f.branch, f.doctor, f.service, f.patient, at("09:05"), at("09:25")],
      ),
    ).rejects.toThrow("no_double_booking");
  });

  it("frees a lapsed hold, and refuses to confirm it", async () => {
    const held = await book(f, "09:20", true);
    expect(held.error).toBeNull();
    expect((await book(f, "09:20")).error?.message).toBe("SLOT_TAKEN");

    await sql("update public.appointments set hold_expires_at = now() - interval '1 second' where id = $1", [
      held.data,
    ]);
    expect((await admin.rpc("confirm_appointment", { p_id: held.data! })).error?.message).toBe(
      "HOLD_EXPIRED",
    );
    expect((await book(f, "09:20")).error).toBeNull();
  });

  it("confirms a live hold and records the history", async () => {
    const held = await book(f, "09:40", true);
    expect((await admin.rpc("confirm_appointment", { p_id: held.data! })).error).toBeNull();
    const events = await sql<{ to_status: string }>(
      "select to_status from public.appointment_events where appointment_id = $1 order by id",
      [held.data],
    );
    expect(events.map((e) => e.to_status)).toEqual(["held", "booked"]);
  });

  it("returns the place on cancel and blocks impossible status changes", async () => {
    await sql("update public.appointments set status = 'cancelled' where doctor_id = $1 and start_at = $2", [
      f.doctor,
      at("09:40"),
    ]);
    expect(await free(f)).toContainEqual(["09:40", 1]);
    await expect(
      sql("update public.appointments set status = 'completed' where doctor_id = $1 and status = 'booked'", [
        f.doctor,
      ]),
    ).rejects.toThrow("BAD_STATUS_CHANGE");
  });
});

describe("capacity, leave and overlaps", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpClinic();
    await addSitting(f, "11:00", "12:00", { slot_min: 30, capacity: 3 });
  });

  it("fills exactly three seats", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => book(f, "11:00")));
    expect(outcomes(results)).toEqual({ booked: 3, errors: ["SLOT_TAKEN"] });
  });

  it("hides slots that fall in leave", async () => {
    const { error } = await f.owner.client.from("time_off").insert({
      clinic_id: f.clinic,
      doctor_id: f.doctor,
      starts_at: at("11:30"),
      ends_at: at("13:00"),
      reason: "leave",
    });
    expect(error).toBeNull();
    expect(await free(f)).toEqual([["11:00", 0]]);
    expect((await book(f, "11:30")).error?.message).toBe("NOT_A_SLOT");
  });

  it("refuses overlapping hours for one doctor", async () => {
    const { error } = await addSitting(f, "11:30", "13:00", { slot_min: 15 });
    expect(error?.code).toBe("23P01");
  });
});

describe("tokens", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpClinic();
    await addSitting(f, "17:00", "20:00", { mode: "token", max_tokens: 40 });
  });

  it("issues unique numbers and never more than the maximum", async () => {
    const results = await Promise.all(Array.from({ length: 100 }, () => book(f, "17:00")));
    expect(outcomes(results)).toEqual({ booked: 40, errors: ["SESSION_FULL"] });
    const tokens = await sql<{ token_no: number }>(
      "select token_no from public.appointments where doctor_id = $1 order by token_no",
      [f.doctor],
    );
    expect(tokens.map((t) => t.token_no)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(await free(f)).toEqual([["17:00", 0]]);
  });

  it("does not reuse a cancelled number", async () => {
    await sql("update public.appointments set status = 'cancelled' where doctor_id = $1 and token_no = 7", [
      f.doctor,
    ]);
    const again = await book(f, "17:00");
    const [row] = await sql<{ token_no: number }>(
      "select token_no from public.appointments where id = $1",
      [again.data],
    );
    expect(row?.token_no).toBe(41);
  });
});

describe("tenant isolation for setup and bookings", () => {
  let a: Fixture;
  let b: Fixture;
  beforeAll(async () => {
    a = await setUpClinic();
    b = await setUpClinic();
    await addSitting(a, "09:00", "10:00", { slot_min: 15 });
    await addSitting(b, "09:00", "10:00", { slot_min: 15 });
    await book(a, "09:00");
    await book(b, "09:00");
  });

  it.each([
    "branches",
    "doctors",
    "services",
    "doctor_branches",
    "doctor_services",
    "schedules",
    "time_off",
    "contacts",
    "patients",
    "queue_sessions",
    "appointments",
    "appointment_events",
  ] as const)("never shows another clinic's %s", async (table) => {
    const { data, error } = await a.owner.client.from(table).select("clinic_id");
    expect(error).toBeNull();
    expect(data!.filter((row) => row.clinic_id !== a.clinic)).toEqual([]);
  });

  it("stops an owner writing into another clinic", async () => {
    const added = await a.owner.client.from("branches").insert({ clinic_id: b.clinic, name: "Mine" });
    expect(added.error?.code).toBe("42501");
    await a.owner.client.from("services").update({ fee_paise: 1 }).eq("id", b.service);
    const [service] = await sql<{ fee_paise: number }>(
      "select fee_paise from public.services where id = $1",
      [b.service],
    );
    expect(service?.fee_paise).toBe(30000);
    // Own clinic_id but the other clinic's doctor: the composite key refuses it.
    const mixed = await a.owner.client
      .from("doctor_branches")
      .insert({ clinic_id: a.clinic, doctor_id: b.doctor, branch_id: a.branch });
    expect(mixed.error?.code).toBe("23503");
  });

  it("stops staff booking or reading slots in another clinic", async () => {
    expect((await book(b, "09:15", false, a.owner.client)).error?.message).toBe("FORBIDDEN");
    const slots = await a.owner.client.rpc("available_slots", {
      p_doctor: b.doctor,
      p_branch: b.branch,
      p_date: DATE,
    });
    expect(slots.error?.message).toBe("FORBIDDEN");
  });

  it("shows a doctor only their own appointments", async () => {
    const doctor = await addStaff(a.owner.id, a.clinic, "doctor");
    expect((await doctor.client.from("appointments").select("id")).data).toEqual([]);
    expect((await doctor.client.from("patients").select("id")).data).toEqual([]);
    await sql("update public.doctors set user_id = $1 where id = $2", [doctor.id, a.doctor]);
    expect((await doctor.client.from("appointments").select("id")).data).toHaveLength(1);
    expect((await doctor.client.from("patients").select("id")).data).toHaveLength(1);
    expect((await book(a, "09:15", false, doctor.client)).error?.message).toBe("FORBIDDEN");
  });

  it("limits a receptionist to their branches", async () => {
    const desk = await addStaff(a.owner.id, a.clinic, "receptionist");
    const other = await a.owner.client
      .from("branches")
      .insert({ clinic_id: a.clinic, name: "Second" })
      .select("id")
      .single();
    await a.owner.client.rpc("set_member_branches", {
      p_membership: desk.membershipId,
      p_branches: [other.data!.id],
    });
    expect((await desk.client.from("appointments").select("id")).data).toEqual([]);
    expect((await book(a, "09:30", false, desk.client)).error?.message).toBe("FORBIDDEN");
    // Setup stays with the owner.
    const edit = await desk.client.from("branches").insert({ clinic_id: a.clinic, name: "No" });
    expect(edit.error?.code).toBe("42501");
  });

  it("blocks setup and booking while suspended", async () => {
    await platform.client.rpc("set_clinic_status", { p_clinic: b.clinic, p_status: "suspended" });
    const edit = await b.owner.client.from("branches").insert({ clinic_id: b.clinic, name: "No" });
    expect(edit.error?.code).toBe("42501");
    expect((await book(b, "09:45")).error?.message).toBe("CLINIC_SUSPENDED");
  });

  it("audits setup changes", async () => {
    const { data } = await a.owner.client
      .from("audit_log")
      .select("action")
      .eq("action", "schedules.insert");
    expect(data?.length).toBe(1);
  });
});
