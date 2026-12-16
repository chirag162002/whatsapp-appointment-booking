// Everything the dashboard shows. Row-level security decides what each role gets.
import type { Status } from "@/features/desk/queries";
import { createClient } from "@/lib/db/server";
import { addDays, istDay, todayIst } from "@/lib/time";
import { istDate, mondayOf, type Visit } from "./queries-shared";

export * from "./queries-shared";

const LIVE: Status[] = ["booked", "checked_in", "with_doctor", "completed", "no_show"];
const WEEKS = 8;

export async function listVisits(clinicId: string, days: string[]): Promise<Visit[]> {
  const supabase = await createClient();
  const all: Visit[] = [];
  // The API returns at most 1000 rows at a time; a busy month has more.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("appointments")
      .select(
        "id, status, mode, start_at, token_no, delay_min, doctor_id, branch_id, " +
          "patients(id, name, birth_year, contacts(phone)), doctors(display_name), services(name_en), branches(name)",
      )
      .eq("clinic_id", clinicId)
      .in("status", LIVE)
      .gte("start_at", istDay(days[0]!).from)
      .lt("start_at", istDay(days.at(-1)!).to)
      .order("start_at")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    all.push(...(data as unknown as Visit[]));
    if (data.length < 1000) return all;
  }
}

/** This week so far against the whole of last week is unfair, so both are whole weeks. */
export async function weekStats(clinicId: string) {
  const supabase = await createClient();
  const monday = mondayOf(todayIst());
  const week = (start: string) => ({ from: istDay(start).from, to: istDay(addDays(start, 6)).to });
  const count = async (start: string, statuses: Status[]) => {
    const { count, error } = await supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", clinicId)
      .in("status", statuses)
      .gte("start_at", week(start).from)
      .lt("start_at", week(start).to);
    if (error) throw error;
    return count ?? 0;
  };
  const patients = async (before?: string) => {
    let query = supabase
      .from("patients")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", clinicId)
      .is("merged_into", null);
    if (before) query = query.lt("created_at", before);
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  };
  const last = addDays(monday, -7);
  const [now, before, missed, missedBefore, total, totalBefore] = await Promise.all([
    count(monday, LIVE),
    count(last, LIVE),
    count(monday, ["no_show"]),
    count(last, ["no_show"]),
    patients(),
    patients(week(monday).from),
  ]);
  return {
    appointments: [now, before] as const,
    patients: [total, totalBefore] as const,
    noShows: [missed, missedBefore] as const,
  };
}

/** Money received in each of the last eight weeks, oldest first, in paise. */
export async function weeklyRevenue(clinicId: string) {
  const supabase = await createClient();
  const first = addDays(mondayOf(todayIst()), -7 * (WEEKS - 1));
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ start: addDays(first, i * 7), paise: 0 }));
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("payments")
      .select("amount_paise, paid_at")
      .eq("clinic_id", clinicId)
      .eq("status", "paid")
      .gte("paid_at", istDay(first).from)
      .order("paid_at")
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    for (const p of data) {
      const monday = mondayOf(istDate(p.paid_at!));
      const week = weeks.find((w) => w.start === monday);
      if (week) week.paise += p.amount_paise;
    }
    if (data.length < 1000) return weeks;
  }
}

export type Person = { id: string; name: string; detail: string; status: string };

export async function patientLists(clinicId: string, today: Visit[]) {
  const supabase = await createClient();
  const [due, missed] = await Promise.all([
    supabase
      .from("follow_ups")
      .select("due_on, patients(id, name)")
      .eq("clinic_id", clinicId)
      .eq("status", "scheduled")
      .order("due_on")
      .limit(5),
    supabase
      .from("appointments")
      .select("start_at, patients(id, name)")
      .eq("clinic_id", clinicId)
      .eq("status", "no_show")
      .gte("start_at", istDay(addDays(todayIst(), -30)).from)
      .order("start_at", { ascending: false })
      .limit(20),
  ]);
  if (due.error) throw due.error;
  if (missed.error) throw missed.error;
  const once = (list: Person[]) => [...new Map(list.map((p) => [p.id, p])).values()].slice(0, 5);
  const short = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

  return {
    Today: once(
      today.map((v) => ({ id: v.patients.id, name: v.patients.name, detail: v.doctors.display_name, status: v.status })),
    ),
    "Follow-ups": once(
      due.data.map((f) => ({ id: f.patients.id, name: f.patients.name, detail: `Due ${short(f.due_on)}`, status: "due" })),
    ),
    "At risk": once(
      missed.data.map((a) => ({
        id: a.patients.id,
        name: a.patients.name,
        detail: `Missed ${short(istDate(a.start_at))}`,
        status: "no_show",
      })),
    ),
  };
}
