"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { kickJobs } from "@/lib/jobs";

// Who may do what is decided inside each database function.
async function session() {
  await requireMember();
  return createClient();
}

function done(message: string) {
  kickJobs();
  revalidatePath("/", "layout");
  return success(message);
}

const booking = z.object({
  doctorId: z.uuid(),
  branchId: z.uuid(),
  serviceId: z.uuid(),
  patientId: z.uuid(),
  start: z.iso.datetime({ offset: true }),
  source: z.enum(["phone", "walk_in"]),
});

export async function bookAppointment(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = booking.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Choose a patient, doctor, service and time.");
  const b = parsed.data;
  const supabase = await session();
  const { data, error } = await supabase.rpc("create_booking", {
    p_doctor: b.doctorId,
    p_branch: b.branchId,
    p_service: b.serviceId,
    p_patient: b.patientId,
    p_start: b.start,
    p_source: b.source,
  });
  if (error) {
    revalidatePath("/book"); // show the slots as they are now
    return fromDbError(error);
  }
  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/appointments/${data}?new=1`);
}

const move = booking.pick({ doctorId: true, branchId: true, start: true }).extend({ id: z.uuid() });

export async function rescheduleAppointment(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = move.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Choose a new time.");
  const supabase = await session();
  const { data, error } = await supabase.rpc("reschedule_appointment", {
    p_id: parsed.data.id,
    p_doctor: parsed.data.doctorId,
    p_branch: parsed.data.branchId,
    p_start: parsed.data.start,
  });
  if (error) {
    revalidatePath("/book");
    return fromDbError(error);
  }
  kickJobs();
  revalidatePath("/", "layout");
  redirect(`/appointments/${data}?new=1`);
}

const status = z.object({
  id: z.uuid(),
  status: z.enum(["checked_in", "with_doctor", "completed", "no_show", "cancelled"]),
});

export async function setStatus(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = status.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const supabase = await session();
  const { error } = await supabase.rpc("set_appointment_status", {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
  });
  return error ? fromDbError(error) : done("Done.");
}

export async function undoStatus(id: string): Promise<ActionState> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return failure("Invalid request.");
  const supabase = await session();
  const { error } = await supabase.rpc("undo_appointment_status", { p_id: parsed.data });
  return error ? fromDbError(error) : done("Undone.");
}

const serial = z.coerce.number().int().positive().optional();
const handled = z.object({ message: serial, notice: serial });

export async function markHandled(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = handled.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const supabase = await session();
  const { error } = await supabase.rpc("mark_handled", {
    p_message: parsed.data.message,
    p_notice: parsed.data.notice,
  });
  return error ? fromDbError(error) : done("Noted.");
}
