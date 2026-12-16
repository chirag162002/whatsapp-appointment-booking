import { beforeAll, describe, expect, it } from "vitest";
import {
  affectedByRemovingSitting,
  affectedByTimeOff,
  affectedByTurningOff,
} from "@/features/setup/impact";
import { addStaff, anon, createPlatformAdmin, setUpClinic, sql } from "./helpers";

type Fixture = Awaited<ReturnType<typeof setUpClinic>>;

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;

const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const TODAY = dayFromNow(0);
// Not 7: that is today's weekday, and the two sittings would overlap.
const LATER = dayFromNow(8);

/** A clinic with slots all day, today and in a week, so tests do not depend on the clock. */
async function setUpDesk() {
  const f = await setUpClinic(platform);
  for (const date of [TODAY, LATER]) {
    await sql(
      `insert into public.schedules
         (clinic_id, doctor_id, branch_id, weekday, start_time, end_time, slot_min)
       values ($1, $2, $3, extract(dow from $4::date), '00:00', '23:59', 5)`,
      [f.clinic, f.doctor, f.branch, date],
    );
  }
  return f;
}

/** A slot today that is still open: the next five-minute mark. */
function soon() {
  const mark = Math.ceil((Date.now() + 1000) / 300_000) * 300_000;
  return new Date(mark).toISOString();
}

const book = (f: Fixture, start: string, source: "phone" | "walk_in" = "phone", patient = f.patient) =>
  f.owner.client.rpc("create_booking", {
    p_doctor: f.doctor,
    p_branch: f.branch,
    p_service: f.service,
    p_patient: patient,
    p_start: start,
    p_source: source,
  });

const later = (time: string) => `${LATER}T${time}:00+05:30`;

async function appointment(id: string) {
  const [row] = await sql<{ status: string; patient_id: string; delay_min: number }>(
    "select status, patient_id, delay_min from public.appointments where id = $1",
    [id],
  );
  return row!;
}

const move = (
  f: Fixture,
  id: string,
  status: "checked_in" | "with_doctor" | "completed" | "no_show" | "cancelled",
  client = f.owner.client,
) => client.rpc("set_appointment_status", { p_id: id, p_status: status });

const addPatient = (f: Fixture, phone: string, name: string, client = f.owner.client) =>
  client.rpc("save_patient", { p_clinic: f.clinic, p_phone: phone, p_name: name });

beforeAll(async () => {
  platform = await createPlatformAdmin();
});

describe("patients and consent", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpClinic(platform);
  });

  it("puts a second person on the same number in the same family", async () => {
    const one = await addPatient(f, "+919811111111", "Ravi");
    const two = await addPatient(f, "+919811111111", "Meena");
    const rows = await sql<{ contact_id: string }>(
      "select contact_id from public.patients where id in ($1, $2)",
      [one.data, two.data],
    );
    expect(new Set(rows.map((r) => r.contact_id)).size).toBe(1);
  });

  it("requires a guardian for a child, and records it", async () => {
    const args = { p_clinic: f.clinic, p_phone: "+919822222222", p_name: "Kid", p_is_minor: true };
    expect((await f.owner.client.rpc("save_patient", args)).error?.message).toBe(
      "GUARDIAN_REQUIRED",
    );
    const saved = await f.owner.client.rpc("save_patient", { ...args, p_guardian: true });
    const { data } = await f.owner.client
      .from("consents")
      .select("purpose, granted")
      .eq("patient_id", saved.data!);
    expect(data).toEqual([{ purpose: "guardian", granted: true }]);
  });

  it("withdraws opt-ins when the number changes, and never rewrites history", async () => {
    const id = (await addPatient(f, "+919833333333", "Old Number")).data!;
    await f.owner.client.rpc("record_consent", {
      p_patient: id,
      p_purpose: "utility",
      p_granted: true,
    });
    await f.owner.client.rpc("save_patient", {
      p_clinic: f.clinic,
      p_phone: "+919844444444",
      p_name: "Old Number",
      p_patient: id,
    });
    const rows = await sql<{ granted: boolean }>(
      "select c.granted from public.consents c join public.patients p using (contact_id) where p.id = $1 order by c.id",
      [id],
    );
    expect(rows.map((r) => r.granted)).toEqual([true, false]);
    await expect(sql("update public.consents set granted = true")).rejects.toThrow("append only");
  });

  it("refuses a number another record uses", async () => {
    const id = (await addPatient(f, "+919855555555", "Mover")).data!;
    const moved = await f.owner.client.rpc("save_patient", {
      p_clinic: f.clinic,
      p_phone: "+919800000001",
      p_name: "Mover",
      p_patient: id,
    });
    expect(moved.error?.message).toBe("PHONE_IN_USE");
  });
});

describe("visit status", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpDesk();
  });

  it("checks a walk-in in at once, and only for today", async () => {
    const walkIn = await book(f, soon(), "walk_in");
    expect(walkIn.error).toBeNull();
    expect((await appointment(walkIn.data!)).status).toBe("checked_in");
    expect((await book(f, later("10:00"), "walk_in")).error?.message).toBe("NOT_TODAY");
  });

  it("runs a visit in order, blocks skips and ignores a second tap", async () => {
    const d = await setUpDesk();
    const id = (await book(d, soon())).data!;
    expect((await move(d, id, "completed")).error?.message).toBe("BAD_STATUS_CHANGE");
    for (const step of ["checked_in", "checked_in", "with_doctor", "completed"] as const) {
      expect((await move(d, id, step)).error).toBeNull();
    }
    expect((await appointment(id)).status).toBe("completed");
  });

  it("does not check in or mark absent ahead of time", async () => {
    const id = (await book(f, later("11:00"))).data!;
    expect((await move(f, id, "checked_in")).error?.message).toBe("NOT_TODAY");
    expect((await move(f, id, "no_show")).error?.message).toBe("TOO_EARLY");
  });

  it("lets a late arrival back only while the seat is free", async () => {
    const d = await setUpDesk();
    const start = soon();
    const late = (await book(d, start)).data!;
    // The slot has begun as far as the appointment row is concerned.
    await sql("update public.appointments set status = 'no_show' where id = $1", [late]);
    const other = (await book(d, start)).data!;
    expect(other).toBeTruthy();
    expect((await move(d, late, "checked_in")).error?.message).toBe("SLOT_TAKEN");
    await move(d, other, "cancelled");
    expect((await move(d, late, "checked_in")).error).toBeNull();
  });

  it("saves a delay on today's waiting patients", async () => {
    const d = await setUpDesk();
    const today = (await book(d, soon())).data!;
    const next = (await book(d, later("09:00"))).data!;
    const { error } = await d.owner.client.rpc("set_delay", {
      p_doctor: d.doctor,
      p_branch: d.branch,
      p_minutes: 20,
    });
    expect(error).toBeNull();
    expect((await appointment(today)).delay_min).toBe(20);
    expect((await appointment(next)).delay_min).toBe(0);
  });
});

describe("rescheduling", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpDesk();
  });
  const reschedule = (id: string, time: string) =>
    f.owner.client.rpc("reschedule_appointment", {
      p_id: id,
      p_doctor: f.doctor,
      p_branch: f.branch,
      p_start: later(time),
    });

  it("moves to a free time and releases the old one", async () => {
    const first = (await book(f, later("09:00"))).data!;
    const moved = await reschedule(first, "09:05");
    expect(moved.error).toBeNull();
    expect((await appointment(first)).status).toBe("rescheduled");
    expect((await book(f, later("09:00"))).error).toBeNull();
  });

  it("keeps the old place when the new one is taken", async () => {
    const mine = (await book(f, later("10:00"))).data!;
    await book(f, later("10:05"));
    expect((await reschedule(mine, "10:05")).error?.message).toBe("SLOT_TAKEN");
    expect((await appointment(mine)).status).toBe("booked");
  });
});

describe("setup warnings", () => {
  it("lists the bookings a change would disturb", async () => {
    const f = await setUpDesk();
    await book(f, later("09:00"));
    const db = f.owner.client;
    const [sitting] = await sql<{ id: string }>(
      "select id from public.schedules where doctor_id = $1 and weekday = extract(dow from $2::date)",
      [f.doctor, LATER],
    );
    const found = await Promise.all([
      affectedByTurningOff(db, "doctor_id", f.doctor),
      affectedByTurningOff(db, "branch_id", f.branch),
      affectedByRemovingSitting(db, sitting!.id),
      affectedByTimeOff(db, f.clinic, { startsAt: later("08:00"), endsAt: later("10:00") }),
    ]);
    expect(found.map((list) => list.length)).toEqual([1, 1, 1, 1]);
  });
});

describe("merge and export", () => {
  let f: Fixture;
  beforeAll(async () => {
    f = await setUpDesk();
  });

  it("moves visits to the kept record and hides the other", async () => {
    const dupe = (await addPatient(f, "+919866666666", "Asha K")).data!;
    const visit = (await book(f, later("12:00"), "phone", dupe)).data!;
    const merged = await f.owner.client.rpc("merge_patients", { p_keep: f.patient, p_drop: dupe });
    expect(merged.error).toBeNull();
    expect((await appointment(visit)).patient_id).toBe(f.patient);
    expect((await book(f, later("12:05"), "phone", dupe)).error?.message).toBe("NOT_FOUND");
    const again = await f.owner.client.rpc("merge_patients", { p_keep: dupe, p_drop: f.patient });
    expect(again.error?.message).toBe("NOT_FOUND");
  });

  it("allows export to owners and permitted receptionists only, and audits it", async () => {
    const desk = await addStaff(f.owner.id, f.clinic, "receptionist");
    const tryIt = (client: typeof desk.client) =>
      client.rpc("authorize_export", { p_clinic: f.clinic });
    expect((await tryIt(desk.client)).error?.message).toBe("FORBIDDEN");
    await f.owner.client.rpc("update_membership", {
      p_membership: desk.membershipId,
      p_role: "receptionist",
      p_can_refund: false,
      p_can_export: true,
      p_active: true,
    });
    expect((await tryIt(desk.client)).error).toBeNull();
    const { data } = await f.owner.client
      .from("audit_log")
      .select("action")
      .eq("action", "export.patients");
    expect(data).toHaveLength(1);
  });
});

describe("another clinic's records", () => {
  let a: Fixture;
  let b: Fixture;
  let theirs: string;
  beforeAll(async () => {
    a = await setUpDesk();
    b = await setUpDesk();
    theirs = (await book(b, later("09:00"))).data!;
  });

  it("cannot be read or changed through any desk function", async () => {
    const c = a.owner.client;
    const attempts = [
      addPatient(b, "+919877777777", "X", c),
      c.rpc("save_patient", {
        p_clinic: a.clinic,
        p_phone: "+919877777777",
        p_name: "X",
        p_patient: b.patient,
      }),
      c.rpc("record_consent", { p_patient: b.patient, p_purpose: "marketing", p_granted: true }),
      c.rpc("merge_patients", { p_keep: a.patient, p_drop: b.patient }),
      c.rpc("merge_patients", { p_keep: b.patient, p_drop: a.patient }),
      c.rpc("authorize_export", { p_clinic: b.clinic }),
      move(a, theirs, "cancelled", c),
      c.rpc("reschedule_appointment", {
        p_id: theirs,
        p_doctor: a.doctor,
        p_branch: a.branch,
        p_start: later("09:30"),
      }),
      c.rpc("set_delay", { p_doctor: b.doctor, p_branch: b.branch, p_minutes: 5 }),
    ];
    for (const result of await Promise.all(attempts)) {
      expect(["FORBIDDEN", "NOT_FOUND"]).toContain(result.error?.message);
    }
    expect((await appointment(theirs)).status).toBe("booked");
    expect((await c.from("consents").select("id").eq("clinic_id", b.clinic)).data).toEqual([]);
  });

  it("gives signed-out callers nothing", async () => {
    const results = await Promise.all([
      anon().from("consents").select("id"),
      anon().rpc("set_appointment_status", { p_id: theirs, p_status: "cancelled" }),
    ]);
    for (const r of results) expect(r.error?.code).toBe("42501");
  });

  it("lets a doctor run only their own list, without cancelling", async () => {
    const doctor = await addStaff(b.owner.id, b.clinic, "doctor");
    expect((await move(b, theirs, "cancelled", doctor.client)).error?.message).toBe("FORBIDDEN");
    await sql("update public.doctors set user_id = $1 where id = $2", [doctor.id, b.doctor]);
    expect((await move(b, theirs, "cancelled", doctor.client)).error?.message).toBe("FORBIDDEN");
    expect((await addPatient(b, "+919888888888", "No", doctor.client)).error?.message).toBe(
      "FORBIDDEN",
    );
  });

  it("stops changes while suspended", async () => {
    await platform.client.rpc("set_clinic_status", { p_clinic: b.clinic, p_status: "suspended" });
    expect((await move(b, theirs, "cancelled")).error?.message).toBe("CLINIC_SUSPENDED");
    expect((await addPatient(b, "+919899999999", "No")).error?.message).toBe("CLINIC_SUSPENDED");
  });
});

describe("live queue channel", () => {
  it("lets staff of the clinic listen, and nobody else", async () => {
    const a = await setUpDesk();
    const b = await setUpClinic(platform);

    const listen = async (client: typeof a.owner.client) => {
      const got: unknown[] = [];
      await client.realtime.setAuth();
      const status = await new Promise<string>((resolve) => {
        client
          .channel(`queue:${a.clinic}`, { config: { private: true } })
          .on("broadcast", { event: "changed" }, (m) => got.push(m.payload))
          .subscribe((s) => {
            if (s !== "CLOSED") resolve(s);
          });
      });
      return { status, got };
    };

    const mine = await listen(a.owner.client);
    const other = await listen(b.owner.client);
    expect(mine.status).toBe("SUBSCRIBED");
    expect(other.status).toBe("CHANNEL_ERROR");

    await book(a, later("15:00"));
    await expect.poll(() => mine.got.length, { timeout: 5000 }).toBeGreaterThan(0);
    // The signal carries no appointment data.
    expect(Object.keys(mine.got[0] as object).filter((k) => k !== "id")).toEqual([]);
    expect(other.got).toEqual([]);

    await Promise.all([a.owner.client.removeAllChannels(), b.owner.client.removeAllChannels()]);
  });
});
