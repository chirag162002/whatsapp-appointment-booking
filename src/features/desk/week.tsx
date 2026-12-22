// The week as a grid: a column per day, a row per hour. Cards stack inside their
// hour, so two doctors at the same time never cover each other.
import Link from "next/link";
import { addDays, formatTime, istToIso } from "@/lib/time";
import type { Row } from "./queries";
import { CARD } from "./today";
import { STATUS_LABELS } from "./status";

const HOUR = 3_600_000;
const IST = 5.5 * HOUR;
/** Shown even when empty, so a quiet week still looks like a working week. */
const OPENING = 9;
const CLOSING = 17;

export function mondayOf(date: string) {
  return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
}

const local = (instant: string | number) => new Date(new Date(instant).getTime() + IST);
const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
const dayLabel = (date: string) =>
  new Date(istToIso(date, "12:00")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric" });

function Card({ row }: { row: Row }) {
  const time = row.mode === "token" ? `#${row.token_no}` : formatTime(row.start_at);
  const state = STATUS_LABELS[row.status];
  return (
    <Link
      href={`/appointments/${row.id}`}
      title={`${row.patients.name} · ${row.doctors.display_name} · ${state}`}
      className={`block min-h-11 rounded-[10px] border px-2 py-1.5 text-xs transition hover:brightness-95 ${CARD[row.status] ?? ""}`}
    >
      <span className="block truncate font-semibold">{row.patients.name}</span>
      <span className="block truncate text-primary">{time}</span>
      <span className="block truncate text-muted-foreground">{state}</span>
    </Link>
  );
}

type Props = { monday: string; rows: Row[]; today: string; now: number };

export function WeekGrid({ monday, rows, today, now }: Props) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const placed = rows.map((row) => ({
    row,
    day: local(row.start_at).toISOString().slice(0, 10),
    hour: local(row.start_at).getUTCHours(),
  }));
  const first = Math.min(OPENING, ...placed.map((p) => p.hour));
  const last = Math.max(CLOSING, ...placed.map((p) => p.hour));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const thisHour = days.includes(today) ? local(now).getUTCHours() : -1;

  return (
    <section aria-label="Week" className="surface overflow-x-auto">
      <table className="w-full min-w-[46rem] table-fixed border-collapse">
        <thead>
          <tr>
            <th className="w-16 border-b p-2 text-xs font-medium text-muted-foreground">IST</th>
            {days.map((day) => (
              <th key={day} scope="col" className="border-b border-l p-1.5 text-xs font-semibold">
                <Link
                  href={`/?date=${day}`}
                  aria-current={day === today ? "date" : undefined}
                  className={`flex min-h-9 items-center justify-center rounded-full hover:bg-muted ${day === today ? "bg-muted text-primary" : "text-muted-foreground"}`}
                >
                  {dayLabel(day)}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((hour) => (
            <tr key={hour}>
              <th scope="row" className="border-b p-1.5 align-top text-xs font-medium text-muted-foreground">
                <span
                  className={`inline-block rounded-full px-2 py-1 whitespace-nowrap ${hour === thisHour ? "border border-primary text-primary" : ""}`}
                >
                  {hourLabel(hour)}
                </span>
              </th>
              {days.map((day) => (
                <td key={day} className={`h-16 border-b border-l p-1 align-top ${day === today ? "bg-muted/50" : ""}`}>
                  <div className="flex flex-col gap-1">
                    {placed
                      .filter((p) => p.day === day && p.hour === hour)
                      .map((p) => (
                        <Card key={p.row.id} row={p.row} />
                      ))}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
