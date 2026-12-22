"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { rupeesToPaise } from "@/lib/money";
import { istToIso } from "@/lib/time";
import {
  affectedByRemovingSitting,
  affectedByTimeOff,
  affectedByTurningOff,
  warning,
} from "./impact";

// Every action is for owners. Row-level security checks it again in the database.
async function owner() {
  const { membership } = await requireMember(["owner"]);
  return { clinicId: membership.clinic_id, supabase: await createClient() };
}

function done(message = "Saved.") {
  revalidatePath("/", "layout");
  return success(message);
}

const optionalId = z.union([z.uuid(), z.literal("").transform(() => undefined)]).optional();
const checkbox = z.stringbool().default(false);
const time = z.string().regex(/^\d\d:\d\d$/);
const date = z.iso.date();
const number = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

const branch = z.object({
  id: optionalId,
  name: z.string().trim().min(2).max(80),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(20),
  mapUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ })]),
  active: checkbox,
  confirm: checkbox,
});

export async function saveBranch(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = branch.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Check the name, and that the map link starts with https://.");
  const { id, mapUrl, confirm, ...rest } = parsed.data;
  const { clinicId, supabase } = await owner();
  if (id && !rest.active && !confirm) {
    const affected = await affectedByTurningOff(supabase, "branch_id", id);
    if (affected.length) return warning(affected);
  }
  const row = { ...rest, map_url: mapUrl };

  const { error } = id
    ? await supabase.from("branches").update(row).eq("id", id)
    : await supabase.from("branches").insert({ ...row, active: true, clinic_id: clinicId });
  return error ? fromDbError(error) : done();
}

const privacy = z.object({ contact: z.string().trim().min(3).max(200) });

export async function savePrivacyContact(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = privacy.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter who patients should contact.");
  const { clinicId, supabase } = await owner();
  const { error } = await supabase.rpc("set_privacy_contact", { p_clinic: clinicId, p_contact: parsed.data.contact });
  return error ? fromDbError(error) : done();
}

const service = z.object({
  id: optionalId,
  nameEn: z.string().trim().min(2).max(80),
  nameHi: z.string().trim().max(80),
  fee: z.string(),
  active: checkbox,
});

export async function saveService(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = service.safeParse(Object.fromEntries(form));
  const fee = parsed.success ? rupeesToPaise(parsed.data.fee) : null;
  if (!parsed.success || fee === null) return failure("Enter a name and a fee in rupees.");
  const { id, nameEn, nameHi, active } = parsed.data;
  const { clinicId, supabase } = await owner();
  const row = { name_en: nameEn, name_hi: nameHi, fee_paise: fee, active };

  const { error } = id
    ? await supabase.from("services").update(row).eq("id", id)
    : await supabase.from("services").insert({ ...row, active: true, clinic_id: clinicId });
  return error ? fromDbError(error) : done();
}

const doctor = z.object({
  id: optionalId,
  displayName: z.string().trim().min(2).max(80),
  speciality: z.string().trim().max(80),
  active: checkbox,
  confirm: checkbox,
});

export async function saveDoctor(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = doctor.safeParse(Object.fromEntries(form));
  const branchIds = z.array(z.uuid()).safeParse(form.getAll("branch"));
  const serviceIds = z.array(z.uuid()).safeParse(form.getAll("service"));
  if (!parsed.success || !branchIds.success || !serviceIds.success) {
    return failure("Enter the doctor's name.");
  }
  if (!branchIds.data.length || !serviceIds.data.length) {
    return failure("Choose at least one branch and one service.");
  }
  // Empty means "use the service fee".
  const fees = serviceIds.data.map((serviceId) => {
    const text = String(form.get(`fee_${serviceId}`) ?? "").trim();
    return { serviceId, fee: text ? rupeesToPaise(text) : undefined };
  });
  if (fees.some((f) => f.fee === null)) return failure("Fees must be amounts in rupees.");

  const { id, displayName, speciality, active, confirm } = parsed.data;
  const { clinicId, supabase } = await owner();
  if (id && !active && !confirm) {
    const affected = await affectedByTurningOff(supabase, "doctor_id", id);
    if (affected.length) return warning(affected);
  }
  const row = { display_name: displayName, speciality };

  const saved = id
    ? await supabase.from("doctors").update({ ...row, active }).eq("id", id).select("id").single()
    : await supabase
        .from("doctors")
        .insert({ ...row, clinic_id: clinicId })
        .select("id")
        .single();
  if (saved.error) return fromDbError(saved.error);
  const doctorId = saved.data.id;

  // Add the chosen links first and remove the others after, so a failure never
  // leaves the doctor with none.
  const added = await supabase.from("doctor_branches").upsert(
    branchIds.data.map((b) => ({ clinic_id: clinicId, doctor_id: doctorId, branch_id: b })),
    { onConflict: "doctor_id,branch_id", ignoreDuplicates: true },
  );
  if (added.error) return fromDbError(added.error);
  const priced = await supabase.from("doctor_services").upsert(
    fees.map((f) => ({
      clinic_id: clinicId,
      doctor_id: doctorId,
      service_id: f.serviceId,
      fee_paise: f.fee ?? null,
    })),
    { onConflict: "doctor_id,service_id" },
  );
  if (priced.error) return fromDbError(priced.error);

  const list = (ids: string[]) => `(${ids.join(",")})`;
  const removed = await Promise.all([
    supabase.from("doctor_branches").delete().eq("doctor_id", doctorId)
      .not("branch_id", "in", list(branchIds.data)),
    supabase.from("doctor_services").delete().eq("doctor_id", doctorId)
      .not("service_id", "in", list(serviceIds.data)),
  ]);
  const failed = removed.find((r) => r.error)?.error;
  return failed ? fromDbError(failed) : done();
}

const sitting = z
  .object({
    doctorId: z.uuid(),
    branchId: z.uuid(),
    start: time,
    end: time,
    mode: z.enum(["slot", "token"]),
    slotMin: number(5, 240),
    bufferMin: number(0, 60),
    capacity: number(1, 20),
    maxTokens: number(1, 500),
  })
  .refine((s) => s.end > s.start);

export async function addSitting(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = sitting.safeParse(Object.fromEntries(form));
  const days = z.array(number(0, 6)).min(1).safeParse(form.getAll("weekday"));
  if (!parsed.success || !days.success) {
    return failure("Choose at least one day, and an end time after the start time.");
  }
  const s = parsed.data;
  const { clinicId, supabase } = await owner();

  const { error } = await supabase.from("schedules").insert(
    days.data.map((weekday) => ({
      clinic_id: clinicId,
      doctor_id: s.doctorId,
      branch_id: s.branchId,
      weekday,
      start_time: s.start,
      end_time: s.end,
      mode: s.mode,
      slot_min: s.mode === "slot" ? s.slotMin : null,
      buffer_min: s.mode === "slot" ? s.bufferMin : 0,
      capacity: s.mode === "slot" ? s.capacity : 1,
      max_tokens: s.mode === "token" ? s.maxTokens : null,
    })),
  );
  return error ? fromDbError(error) : done("Hours added.");
}

const removal = z.object({ id: z.uuid(), confirm: checkbox });

export async function removeSitting(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = removal.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const { supabase } = await owner();

  if (!parsed.data.confirm) {
    const affected = await affectedByRemovingSitting(supabase, parsed.data.id);
    if (affected.length) return warning(affected);
  }
  const { error } = await supabase.from("schedules").delete().eq("id", parsed.data.id);
  return error ? fromDbError(error) : done("Removed.");
}

const timeOff = z.object({
  doctorId: optionalId,
  branchId: optionalId,
  fromDate: date,
  toDate: date,
  fromTime: z.union([time, z.literal("")]),
  toTime: z.union([time, z.literal("")]),
  note: z.string().trim().max(120),
  confirm: checkbox,
});

export async function addTimeOff(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = timeOff.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter the first and last day.");
  const t = parsed.data;

  const startsAt = istToIso(t.fromDate, t.fromTime || "00:00");
  // No end time means the whole of the last day.
  const endsAt = t.toTime
    ? istToIso(t.toDate, t.toTime)
    : new Date(Date.parse(istToIso(t.toDate, "00:00")) + 86_400_000).toISOString();
  if (endsAt <= startsAt) return failure("The end must be after the start.");

  const { clinicId, supabase } = await owner();
  const range = { doctorId: t.doctorId, branchId: t.branchId, startsAt, endsAt };
  if (!t.confirm) {
    const affected = await affectedByTimeOff(supabase, clinicId, range);
    if (affected.length) return warning(affected);
  }
  const { error } = await supabase.from("time_off").insert({
    clinic_id: clinicId,
    doctor_id: t.doctorId ?? null,
    branch_id: t.branchId ?? null,
    starts_at: startsAt,
    ends_at: endsAt,
    reason: t.doctorId ? "leave" : "holiday",
    note: t.note,
  });
  return error ? fromDbError(error) : done("Added.");
}

export async function removeTimeOff(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = removal.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const { supabase } = await owner();
  const { error } = await supabase.from("time_off").delete().eq("id", parsed.data.id);
  return error ? fromDbError(error) : done("Removed.");
}
