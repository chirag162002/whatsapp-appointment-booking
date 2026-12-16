"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { addDays, formatTime } from "@/lib/time";
import { dayParts, hourLabel, istHour, toneOf } from "./format";
import { istDate, mondayOf, type View, type Visit } from "./queries-shared";

type Pick = { selected: string | null; onPick: (visit: Visit) => void };
type Data = { visits: Visit[]; today: string };

function Block({ visit, selected, onPick }: Pick & { visit: Visit }) {
  const on = visit.id === selected;
  return (
    <button
      type="button"
      onClick={() => onPick(visit)}
      aria-pressed={on}
      aria-label={`${visit.patients.name}, ${visit.services.name_en}, ${formatTime(visit.start_at)}`}
      className={`block min-h-11 w-full rounded-[8px] px-1.5 py-1 text-left text-xs leading-tight transition hover:-translate-y-px hover:shadow-md wide:px-2 wide:text-[13px] ${
        on ? "bg-primary text-primary-foreground shadow-md" : toneOf(visit.services.name_en)
      }`}
    >
      <span className="block truncate font-semibold">{visit.patients.name}</span>
      <span className="block truncate">{visit.services.name_en}</span>
    </button>
  );
}

/** One column for a day, seven for a week. Hours stretch to fit what is booked. */
function TimeGrid({ days, visits, today, ...pick }: Pick & Data & { days: string[] }) {
  const hours = visits.map((v) => istHour(v.start_at));
  const first = Math.min(9, ...hours);
  const last = Math.max(17, ...hours);
  return (
    <div className="max-h-[36rem] overflow-auto">
      <table className={`w-full table-fixed border-collapse ${days.length > 1 ? "min-w-[700px]" : ""}`}>
        <caption className="sr-only">Appointments by time and day</caption>
        <thead>
          <tr>
            <td className="w-[68px] border border-border" />
            {days.map((d) => (
              <th
                key={d}
                scope="col"
                className={`border border-border py-1.5 text-xs font-semibold ${d === today ? "bg-blue-soft text-booked" : ""}`}
              >
                {dayParts(d).weekday}
                <span className="block font-normal">{dayParts(d).dayMonth}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: last - first + 1 }, (_, i) => first + i).map((hour) => (
            <tr key={hour} className="h-[56px]">
              <th scope="row" className="border border-border px-1.5 text-right text-xs font-medium whitespace-nowrap text-muted-foreground">
                {hourLabel(hour)}
              </th>
              {days.map((d) => (
                <td key={d} className={`space-y-1 border border-border p-1 align-top ${d === today ? "bg-muted" : ""}`}>
                  {visits
                    .filter((v) => istDate(v.start_at) === d && istHour(v.start_at) === hour)
                    .map((v) => (
                      <Block key={v.id} visit={v} {...pick} />
                    ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Month({ days, visits, today, month }: Data & { days: string[]; month: string }) {
  return (
    <div className="grid grid-cols-7 border-t border-l border-border">
      {days.slice(0, 7).map((d) => (
        <p key={d} className="border-r border-b border-border py-1.5 text-center text-xs font-semibold">
          {dayParts(d).weekday}
        </p>
      ))}
      {days.map((d) => {
        const count = visits.filter((v) => istDate(v.start_at) === d).length;
        return (
          <Link
            key={d}
            href={`/?view=day&date=${d}`}
            scroll={false}
            aria-label={`${dayParts(d).full}, ${count} appointments`}
            className={`h-[74px] min-w-0 border-r border-b border-border p-1.5 text-xs hover:bg-muted ${
              d.startsWith(month) ? "" : "text-muted-foreground"
            } ${d === today ? "bg-blue-soft font-bold" : ""}`}
          >
            {dayParts(d).date}
            {count > 0 && <span className="mt-1 block truncate rounded-[6px] bg-blue-soft px-1.5 py-0.5 text-booked">{count}</span>}
          </Link>
        );
      })}
    </div>
  );
}

const TITLE: Record<View, string> = { day: "Daily", week: "Weekly", month: "Monthly" };

type Props = Pick & Data & { view: View; date: string; days: string[]; canBook: boolean };

export function Calendar({ view, date, days, visits, today, canBook, ...pick }: Props) {
  const href = (v: View, d: string) => `/?view=${v}&date=${d}`;
  const step = (by: 1 | -1) => {
    if (view === "day") return addDays(date, by);
    if (view === "week") return addDays(date, 7 * by);
    const first = `${date.slice(0, 8)}01`;
    return `${addDays(first, by < 0 ? -1 : 32).slice(0, 8)}01`;
  };
  const range =
    view === "day"
      ? dayParts(date).full
      : view === "week"
        ? `${dayParts(mondayOf(date)).dayMonth} to ${dayParts(addDays(mondayOf(date), 6)).dayMonth}`
        : dayParts(date).monthYear;
  const arrow = buttonVariants({ variant: "outline", size: "icon" });
  const shown = visits.filter((v) => days.includes(istDate(v.start_at)));

  return (
    <section aria-label="Appointments calendar" className="glass min-w-0 p-4">
      <h2 className="text-xl font-bold">{TITLE[view]} appointments</h2>
      <div className="my-3 flex flex-wrap items-center gap-2">
        <Link href={href(view, step(-1))} scroll={false} className={arrow} aria-label="Previous">
          <ChevronLeft aria-hidden />
        </Link>
        <p aria-live="polite" className="min-w-40 text-center text-sm font-semibold">
          {range}
        </p>
        <Link href={href(view, step(1))} scroll={false} className={arrow} aria-label="Next">
          <ChevronRight aria-hidden />
        </Link>
        <div role="group" aria-label="View" className="flex rounded-[10px] border border-border bg-field p-0.5 min-[900px]:ml-auto">
          {(["day", "week", "month"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, date)}
              scroll={false}
              aria-current={view === v ? "true" : undefined}
              className="flex min-h-8 items-center rounded-[8px] px-3 text-[13px] font-medium capitalize aria-[current]:bg-primary aria-[current]:text-primary-foreground max-md:min-h-10"
            >
              {v}
            </Link>
          ))}
        </div>
        {canBook && (
          <Link href="/book" className={buttonVariants()}>
            <Plus aria-hidden />
            Add appointment
          </Link>
        )}
      </div>
      <div className="overflow-hidden rounded-[10px] bg-field">
        {view === "month" ? (
          <Month days={days} visits={visits} today={today} month={date.slice(0, 7)} />
        ) : shown.length === 0 ? (
          <p className="px-4 py-16 text-center text-sm text-muted-foreground">
            No appointments in this period.{canBook && " Use Add appointment to book one."}
          </p>
        ) : (
          <TimeGrid days={days} visits={shown} today={today} {...pick} />
        )}
      </div>
    </section>
  );
}
