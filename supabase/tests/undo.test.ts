import { beforeAll, describe, expect, it } from "vitest";
import { addStaff, createPlatformAdmin, setUpClinic, sql } from "./helpers";

let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
let f: Awaited<ReturnType<typeof setUpClinic>>;
let appointment: string;

beforeAll(async () => {
  platform = await createPlatformAdmin();
  f = await setUpClinic(platform);
  const [row] = await sql<{ id: string }>(
    `insert into public.appointments (clinic_id, branch_id, doctor_id, service_id, patient_id,
       start_at, end_at, block_end_at, mode, seat, status, source, fee_paise)
     values ($1, $2, $3, $4, $5, now(), now() + interval '15 min', now() + interval '15 min',
       'slot', 1, 'booked', 'phone', 30000) returning id`,
    [f.clinic, f.branch, f.doctor, f.service, f.patient],
  );
  appointment = row!.id;
});

const statusOf = async () =>
  (await sql<{ status: string }>("select status from public.appointments where id = $1", [appointment]))[0]!.status;
const set = (status: "checked_in" | "cancelled") =>
  f.owner.client.rpc("set_appointment_status", { p_id: appointment, p_status: status });
const undo = (client = f.owner.client) => client.rpc("undo_appointment_status", { p_id: appointment });

describe("undoing a status change", () => {
  it("takes back the caller's own last change, once", async () => {
    await set("checked_in");
    const colleague = await addStaff(f.owner.id, f.clinic, "receptionist");
    expect((await undo(colleague.client)).error?.message).toBe("CANNOT_UNDO");
    expect((await undo()).error).toBeNull();
    expect(await statusOf()).toBe("booked");
    // The normal rules are back in force.
    const jump = f.owner.client.rpc("set_appointment_status", { p_id: appointment, p_status: "completed" });
    expect((await jump).error?.message).toBe("BAD_STATUS_CHANGE");
  });

  it("is not offered after a minute, or across clinics", async () => {
    await set("checked_in");
    const other = await setUpClinic(platform);
    expect((await undo(other.owner.client)).error?.message).toBe("FORBIDDEN");
    await sql("update public.appointment_events set at = at - interval '2 minutes' where appointment_id = $1", [
      appointment,
    ]);
    expect((await undo()).error?.message).toBe("CANNOT_UNDO");
  });

  it("never brings back a cancellation", async () => {
    await set("cancelled");
    expect((await undo()).error?.message).toBe("CANNOT_UNDO");
    expect(await statusOf()).toBe("cancelled");
  });
});
