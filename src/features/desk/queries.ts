import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";

export type Status = Database["public"]["Enums"]["appointment_status"];

export const STATUS_LABELS: Record<Status, string> = {
  held: "Being booked",
  booked: "Booked",
  checked_in: "Checked in",
  with_doctor: "With doctor",
  completed: "Completed",
  no_show: "No-show",
  cancelled: "Cancelled",
  expired: "Expired",
  rescheduled: "Rescheduled",
};

/** Appointments that still occupy their place. */
const LIVE: Status[] = ["booked", "checked_in", "with_doctor", "completed", "no_show"];

export const APPOINTMENT_FIELDS =
  "id, status, mode, start_at, token_no, delay_min, doctor_id, branch_id, " +
  "patients(id, name), doctors(display_name), services(name_en), branches(name)";

export type Row = {
  id: string;
  status: Status;
  mode: "slot" | "token";
  start_at: string;
  token_no: number | null;
  delay_min: number;
  doctor_id: string;
  branch_id: string;
  patients: { id: string; name: string };
  doctors: { display_name: string };
  services: { name_en: string };
  branches: { name: string };
};

type Filter = {
  clinicId: string;
  from: string;
  to: string;
  doctorId?: string;
  branchId?: string;
};

/** Row-level security narrows this to the caller's branches or own list. */
export async function listAppointments(f: Filter): Promise<Row[]> {
  const supabase = await createClient();
  let query = supabase
    .from("appointments")
    .select(APPOINTMENT_FIELDS)
    .eq("clinic_id", f.clinicId)
    .in("status", LIVE)
    .gte("start_at", f.from)
    .lt("start_at", f.to)
    .order("start_at")
    .order("token_no")
    .limit(1000);
  if (f.doctorId) query = query.eq("doctor_id", f.doctorId);
  if (f.branchId) query = query.eq("branch_id", f.branchId);
  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as Row[];
}

/** Doctors and branches for the filter and booking menus. */
export async function listResources(clinicId: string) {
  const supabase = await createClient();
  const [doctors, branches] = await Promise.all([
    supabase
      .from("doctors")
      .select("id, display_name, doctor_branches(branch_id), doctor_services(services(id, name_en, active))")
      .eq("clinic_id", clinicId)
      .eq("active", true)
      .order("display_name"),
    supabase.from("branches").select("id, name").eq("clinic_id", clinicId).eq("active", true).order("name"),
  ]);
  if (doctors.error) throw doctors.error;
  if (branches.error) throw branches.error;
  return { doctors: doctors.data, branches: branches.data };
}
