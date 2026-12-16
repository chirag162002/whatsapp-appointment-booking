import { z } from "zod";
import { createClient } from "@/lib/db/server";
import { addDays, todayIst } from "@/lib/time";

const day = z.iso.date();
const optionalId = z.uuid().optional().catch(undefined);

/** Bad or missing filters fall back to the last 30 days, everywhere. */
export function reportFilters(query: Record<string, unknown>) {
  const today = todayIst();
  let from = day.safeParse(query.from).data ?? addDays(today, -29);
  let to = day.safeParse(query.to).data ?? today;
  if (from > to) [from, to] = [to, from];
  return { from, to, branch: optionalId.parse(query.branch || undefined), doctor: optionalId.parse(query.doctor || undefined) };
}

export async function clinicReport(clinicId: string, f: ReturnType<typeof reportFilters>) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("clinic_report", {
    p_clinic: clinicId,
    p_from: f.from,
    p_to: f.to,
    p_branch: f.branch,
    p_doctor: f.doctor,
  });
  if (error) throw error;
  return data;
}

export const SECTIONS = {
  total: "Visits",
  money: "Money",
  method: "Received by",
  source: "Booked through",
  hour: "Busiest hours",
  doctor: "By doctor",
} as const;

const LABELS: Record<string, string> = {
  bookings: "Bookings",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-shows",
  received: "Received",
  refunded: "Refunded",
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  online: "Online",
  whatsapp: "WhatsApp",
  walk_in: "Walk-in",
  phone: "Phone",
};

export function labelOf(section: string, label: string) {
  if (section === "hour") return `${label}:00`;
  return section === "doctor" ? label : (LABELS[label] ?? label);
}
