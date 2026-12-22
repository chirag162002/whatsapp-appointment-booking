// Beside the day's list: a month to pick another day from, and who is sitting.
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { addDays, formatTime, WEEKDAYS } from "@/lib/time";
import type { Row } from "./queries";

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const firstOf = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
/** Monday is the first column. */
const MONDAY_FIRST = [...WEEKDAYS.slice(1), WEEKDAYS[0]!];

/** `keep` carries the chosen view along when another day is picked. */
export function MonthPicker({ date, today, keep }: { date: string; today: string; keep: string }) {
  const year = utc(date).getUTCFullYear();
  const month = utc(date).getUTCMonth();
  const first = firstOf(year, month);
  const blanks = (utc(first).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const title = utc(first).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

  return (
    <nav aria-label="Calendar" className="p-3">
      <div className="flex items-center gap-1 pb-2">
        <h2 className="mr-auto pl-1 text-sm font-bold">{title}</h2>
        {[-1, 1].map((step) => (
          <Link
            key={step}
            href={`/?date=${firstOf(year, month + step)}${keep}`}
            aria-label={step < 0 ? "Month before" : "Month after"}
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            {step < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-7 text-center text-[13px]">
        {MONDAY_FIRST.map((day) => (
          <span key={day} className="pb-1 text-xs font-medium text-muted-foreground">
            {day.slice(0, 3)}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const day = addDays(first, i);
          const look =
            day === date
              ? "bg-linear-to-br from-primary to-primary-bright font-semibold text-primary-foreground"
              : `hover:bg-muted ${day === today ? "border border-primary font-semibold text-primary" : ""}`;
          return (
            <Link
              key={day}
              href={`/?date=${day}${keep}`}
              prefetch={false}
              aria-current={day === date ? "date" : undefined}
              aria-label={utc(day).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "long" })}
              className={`mx-auto grid size-9 place-items-center rounded-full max-md:size-11 ${look}`}
            >
              {i + 1}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function DoctorsOfDay({ rows }: { rows: Row[] }) {
  const doctors = Map.groupBy(rows, (r) => r.doctor_id);
  return (
    <section aria-label="Doctors" className="border-t p-4">
      <h2 className="pb-1 text-sm font-bold">Doctors</h2>
      {doctors.size === 0 && <p className="text-sm text-muted-foreground">No appointments this day.</p>}
      {[...doctors].map(([id, list]) => {
        const name = list[0]!.doctors.display_name;
        const next = list.find((r) => r.status === "booked");
        return (
          <div key={id} className="flex items-center gap-3 py-2">
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-blue-soft text-xs font-bold text-booked">
              {name.replace(/^Dr\.?\s+/i, "").split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className="block text-[13px] text-muted-foreground">
                {list.length} {list.length === 1 ? "patient" : "patients"}
                {next && ` · next ${formatTime(next.start_at)}`}
              </span>
            </span>
          </div>
        );
      })}
    </section>
  );
}
