// Shared by the dashboard in the browser and its queries on the server.
import type { Row } from "@/features/desk/queries";
import { addDays } from "@/lib/time";

export type View = "day" | "week" | "month";

export type Visit = Omit<Row, "patients"> & {
  patients: { id: string; name: string; birth_year: number | null; contacts: { phone: string | null } };
};

const dayOfWeek = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const mondayOf = (date: string) => addDays(date, -((dayOfWeek(date) + 6) % 7));
/** The date in India of a stored moment. */
export const istDate = (at: string) => new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function daysShown(view: View, date: string): string[] {
  if (view === "day") return [date];
  const first = view === "week" ? mondayOf(date) : mondayOf(`${date.slice(0, 8)}01`);
  return Array.from({ length: view === "week" ? 7 : 42 }, (_, i) => addDays(first, i));
}
