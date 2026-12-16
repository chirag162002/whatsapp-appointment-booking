// What a patient can choose from. Used by the chat bot and the Flow endpoint,
// which run without a signed-in user: every query names the clinic.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { formatRupees } from "@/lib/money";
import { addDays, todayIst } from "@/lib/time";
import { t, type Language } from "./replies";

export type Db = SupabaseClient<Database>;

type Result = { data: unknown; error: { message: string } | null };

/** The data of a database call, or a thrown error. Keeps the success type, nulls included. */
export function must<R extends Result>(result: R): R extends { error: null } ? R["data"] : never {
  if (result.error) throw new Error(result.error.message);
  return result.data as R extends { error: null } ? R["data"] : never;
}

/** Bookable doctor, branch and service combinations: active and with weekly hours. */
export async function catalogue(db: Db, clinicId: string) {
  const [doctors, branches, hours] = await Promise.all([
    db
      .from("doctors")
      .select("id, display_name, speciality, doctor_services(fee_paise, services(id, name_en, name_hi, fee_paise, active))")
      .eq("clinic_id", clinicId)
      .eq("active", true)
      .order("display_name"),
    db.from("branches").select("id, name, address, map_url, phone").eq("clinic_id", clinicId).eq("active", true).order("name"),
    db.from("schedules").select("doctor_id, branch_id, doctors!inner(doctor_branches(branch_id))").eq("clinic_id", clinicId),
  ]);
  const sits = new Set(
    must(hours)
      .filter((h) => h.doctors.doctor_branches.some((l) => l.branch_id === h.branch_id))
      .map((h) => `${h.doctor_id}:${h.branch_id}`),
  );
  const open = must(doctors).filter(
    (d) => d.doctor_services.some((s) => s.services.active) && [...sits].some((k) => k.startsWith(d.id)),
  );
  return {
    branches: must(branches).filter((b) => open.some((d) => sits.has(`${d.id}:${b.id}`))),
    allBranches: must(branches),
    doctorsAt: (branchId: string) => open.filter((d) => sits.has(`${d.id}:${branchId}`)),
    servicesOf: (doctorId: string, language: Language) =>
      (open.find((d) => d.id === doctorId)?.doctor_services ?? [])
        .filter((l) => l.services.active)
        .map((l) => ({
          id: l.services.id,
          name: (language === "hi" && l.services.name_hi) || l.services.name_en,
          fee: formatRupees(l.fee_paise ?? l.services.fee_paise),
        })),
  };
}

const locale = (language: Language) => (language === "hi" ? "hi-IN" : "en-IN");

export const dayLabel = (date: string, language: Language) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(locale(language), {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export const clockLabel = (value: string, language: Language) =>
  new Date(value).toLocaleTimeString(locale(language), {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  });

export const whenLabel = (value: string, language: Language) =>
  `${dayLabel(new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), language)}, ${clockLabel(value, language)}`;

/** Places still open on a date that have not already passed. */
export async function freeTimes(db: Db, doctorId: string, branchId: string, date: string, language: Language) {
  const slots = must(
    await db.rpc("available_slots", { p_doctor: doctorId, p_branch: branchId, p_date: date }),
  );
  const now = Date.now();
  return slots
    .filter((s) => s.free > 0 && Date.parse(s.mode === "slot" ? s.start_at : s.end_at) > now)
    .map((s) => {
      const from = clockLabel(s.start_at, language);
      return s.mode === "slot"
        ? { start: s.start_at, title: from, description: undefined }
        : {
            start: s.start_at,
            title: t(language, "time.queue", { from, to: clockLabel(s.end_at, language) }),
            description: t(language, "time.left", { count: s.free }),
          };
    });
}

/** Up to `count` dates with something free, looking at most 45 days ahead. */
export async function freeDays(db: Db, doctorId: string, branchId: string, language: Language, count = 21) {
  const days: string[] = [];
  const today = todayIst();
  for (let from = 0; from < 45 && days.length < count; from += 7) {
    const week = Array.from({ length: 7 }, (_, i) => addDays(today, from + i));
    const free = await Promise.all(week.map((d) => freeTimes(db, doctorId, branchId, d, language)));
    days.push(...week.filter((_, i) => free[i]!.length > 0));
  }
  return days.slice(0, count);
}

export type Appointment = Awaited<ReturnType<typeof upcoming>>[number];

const FIELDS =
  "id, status, mode, start_at, token_no, fee_paise, doctor_id, branch_id, service_id, patient_id, " +
  "patients!inner(name, contact_id), doctors(display_name), branches(name, address, phone)";

type Row = Database["public"]["Tables"]["appointments"]["Row"] & {
  patients: { name: string; contact_id: string };
  doctors: { display_name: string };
  branches: { name: string; address: string; phone: string };
};

/** Appointments of everyone on this number, and no one else's. */
export async function upcoming(db: Db, contactId: string): Promise<Row[]> {
  const result = await db
    .from("appointments")
    .select(FIELDS)
    .eq("patients.contact_id", contactId)
    .eq("status", "booked")
    .gte("start_at", new Date().toISOString())
    .order("start_at")
    .limit(10);
  return must(result) as unknown as Row[];
}

export async function appointmentOf(db: Db, contactId: string, id: string): Promise<Row | null> {
  const result = await db.from("appointments").select(FIELDS).eq("id", id).eq("patients.contact_id", contactId).maybeSingle();
  return must(result) as unknown as Row | null;
}

export function summary(a: Row, language: Language) {
  const when = whenLabel(a.start_at, language);
  return t(language, "summary", {
    name: a.patients.name,
    when: a.mode === "token" ? t(language, "summary.token", { token: a.token_no!, when }) : when,
    doctor: a.doctors.display_name,
    branch: [a.branches.name, a.branches.address].filter(Boolean).join(", "),
    fee: formatRupees(a.fee_paise),
  });
}
