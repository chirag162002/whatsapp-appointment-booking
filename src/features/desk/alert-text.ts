// Who to phone and what to tell them, for a message that did not arrive.
import { formatDateTime } from "@/lib/time";

const ABOUT: Record<string, string> = {
  confirmation: "Booked",
  details: "Appointment details",
  rescheduled: "Moved",
  cancelled: "Cancelled",
  delay: "Doctor running late",
  reminder24: "Reminder",
  reminder2: "Reminder",
};

const WHY: Record<string, string> = {
  no_consent: "has not agreed to messages",
  opted_out: "sent STOP",
  not_connected: "WhatsApp is not connected",
};

type Call = {
  kind: string | null;
  problem?: string | null;
  appointment: { start_at: string; patients: { name: string } } | null;
  /** Everyone on the number, for messages that are not about an appointment. */
  family: { name: string }[];
};

export function alertText({ kind, problem, appointment, family }: Call) {
  const name = appointment?.patients.name ?? family.map((p) => p.name).join(", ");
  const about = [(kind && ABOUT[kind]) || "Chat reply", appointment && formatDateTime(appointment.start_at)]
    .filter(Boolean)
    .join(" ");
  const why = problem ? WHY[problem] : undefined;
  return { name: name || "Name not known", reason: why ? `${about} (${why})` : about };
}
