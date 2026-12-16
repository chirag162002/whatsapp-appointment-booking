// Which booked appointments would a schedule change disturb?
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionState } from "@/lib/action-state";
import type { Database } from "@/lib/db/types";
import { formatDateTime } from "@/lib/time";

type Client = SupabaseClient<Database>;
type TimeOff = { doctorId?: string; branchId?: string; startsAt: string; endsAt: string };

const upcoming = (supabase: Client) =>
  supabase
    .from("appointments")
    .select("start_at")
    .in("status", ["held", "booked"])
    .gte("start_at", new Date().toISOString())
    .order("start_at")
    .limit(500);

export async function affectedByTimeOff(supabase: Client, clinicId: string, off: TimeOff) {
  let query = upcoming(supabase)
    .eq("clinic_id", clinicId)
    .lt("start_at", off.endsAt)
    .gt("end_at", off.startsAt);
  if (off.doctorId) query = query.eq("doctor_id", off.doctorId);
  if (off.branchId) query = query.eq("branch_id", off.branchId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map((a) => a.start_at);
}

export async function affectedByTurningOff(
  supabase: Client,
  column: "doctor_id" | "branch_id",
  id: string,
) {
  const { data, error } = await upcoming(supabase).eq(column, id);
  if (error) throw error;
  return data.map((a) => a.start_at);
}

export async function affectedByRemovingSitting(supabase: Client, scheduleId: string) {
  const sitting = await supabase
    .from("schedules")
    .select("doctor_id, branch_id, weekday, start_time, end_time")
    .eq("id", scheduleId)
    .single();
  if (sitting.error) throw sitting.error;
  const { doctor_id, branch_id, weekday, start_time, end_time } = sitting.data;

  const { data, error } = await upcoming(supabase)
    .eq("doctor_id", doctor_id)
    .eq("branch_id", branch_id);
  if (error) throw error;
  return data.map((a) => a.start_at).filter((at) => inSitting(at, weekday, start_time, end_time));
}

export function inSitting(at: string, weekday: number, start: string, end: string) {
  // Shift to India time, then read the parts as if they were UTC.
  const local = new Date(Date.parse(at) + 5.5 * 3_600_000).toISOString();
  const day = new Date(local).getUTCDay();
  const clock = local.slice(11, 16);
  return day === weekday && clock >= start.slice(0, 5) && clock < end.slice(0, 5);
}

export function warning(times: string[]): ActionState {
  const shown = times.slice(0, 5).map(formatDateTime).join("; ");
  const more = times.length > 5 ? ` and ${times.length - 5} more` : "";
  return {
    ok: false,
    confirm: true,
    message: `This affects ${times.length} booked appointment(s): ${shown}${more}. They are not cancelled automatically.`,
  };
}
