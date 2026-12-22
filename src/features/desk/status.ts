// Kept apart from the queries so screens in the browser can use it.
import type { Database } from "@/lib/db/types";

export type Status = Database["public"]["Enums"]["appointment_status"];

export const STATUS_LABELS: Record<Status, string> = {
  held: "Being booked",
  booked: "Booked",
  checked_in: "Arrived",
  with_doctor: "With doctor",
  completed: "Done",
  no_show: "No-show",
  cancelled: "Cancelled",
  expired: "Expired",
  rescheduled: "Rescheduled",
};
