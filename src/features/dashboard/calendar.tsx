"use client";

import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { dayParts, hourLabel } from "./format";
import { HOURS, LUNCH, TODAY, VISITS, type Visit, type VisitType } from "./sample";

export type View = "Day" | "Week" | "Month";
/** Days from the sample week's Monday. */
export type Cursor = number;

const TONE: Record<VisitType, string> = {
  Consultation: "bg-[#def5e7] text-[#0f4f2b]",
  "Follow-up": "bg-[#ece7fd] text-[#3b2a85]",
  "Check-up": "bg-[#dceafd] text-[#0b3f94]",
};

type Pick = { selected: string | null; onPick: (visit: Visit) => void };

function Block({ visit, selected, onPick }: Pick & { visit: Visit }) {
  const on = visit.id === selected;
  return (
    <button
      type="button"
      onClick={() => onPick(visit)}
      aria-pressed={on}
      aria-label={`${visit.name}, ${visit.type}, ${dayParts(visit.day).dayMonth} ${hourLabel(visit.hour)}`}
      className={`block min-h-11 w-full rounded-[8px] px-1.5 py-1 text-left text-xs wide:px-2 wide:text-[13px] leading-tight transition hover:-translate-y-px hover:shadow-md ${
        on ? "bg-[#0b5cd5] text-white shadow-md" : TONE[visit.type]
      }`}
    >
      <span className="block truncate font-semibold">{visit.short}</span>
      <span className="block truncate">{visit.type === "Consultation" ? "Consult" : visit.type}</span>
    </button>
  );
}

/** One column for a day, seven for a week. */
function TimeGrid({ days, ...pick }: Pick & { days: number[] }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full table-fixed border-collapse ${days.length > 1 ? "min-w-[700px]" : ""}`}>
        <caption className="sr-only">Appointments by time and day</caption>
        <thead>
          <tr>
            <td className="w-[68px] border border-border" />
            {days.map((d) => (
              <th
                key={d}
                scope="col"
                className={`border border-border py-1.5 text-xs font-semibold ${d === TODAY ? "bg-[#d5e5fd] text-[#0b3f94]" : ""}`}
              >
                {dayParts(d).weekday}
                <span className="block font-normal">{dayParts(d).dayMonth}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {HOURS.map((hour) => (
            <tr key={hour} className="h-[56px]">
              <th scope="row" className="border border-border px-1.5 text-right text-xs font-medium whitespace-nowrap text-muted-foreground">
                {hourLabel(hour)}
              </th>
              {days.map((d) => (
                <td key={d} className={`border border-border p-1 align-middle ${d === TODAY ? "bg-[#eef5ff]" : ""}`}>
                  {hour === LUNCH && d < 5 ? (
                    <span className="block rounded-[8px] bg-[#e9edf4] py-1.5 text-center text-xs text-muted-foreground">Lunch</span>
                  ) : (
                    VISITS.filter((v) => v.day === d && v.hour === hour).map((v) => <Block key={v.id} visit={v} {...pick} />)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Month({ cursor, onDay }: { cursor: Cursor; onDay: (day: number) => void }) {
  const { month, date } = dayParts(cursor);
  const first = cursor - (date - 1);
  const lead = ((first % 7) + 7) % 7;
  const days = Array.from({ length: 42 }, (_, i) => first - lead + i);
  return (
    <div className="grid grid-cols-7 border-t border-l border-border">
      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
        <p key={d} className="border-r border-b border-border py-1.5 text-center text-xs font-semibold">
          {dayParts(d).weekday}
        </p>
      ))}
      {days.map((d) => {
        const count = VISITS.filter((v) => v.day === d).length;
        return (
          <button
            key={d}
            type="button"
            onClick={() => onDay(d)}
            aria-label={`${dayParts(d).full}, ${count} appointments`}
            className={`h-[74px] border-r border-b border-border p-1.5 text-left text-xs hover:bg-muted ${
              dayParts(d).month === month ? "" : "text-muted-foreground"
            } ${d === TODAY ? "bg-[#d5e5fd] font-bold" : ""}`}
          >
            {dayParts(d).date}
            {count > 0 && <span className="mt-1 block truncate rounded-[6px] bg-[#dceafd] px-1.5 py-0.5 text-[#0b3f94]">{count} visits</span>}
          </button>
        );
      })}
    </div>
  );
}

type Props = Pick & {
  view: View;
  setView: (view: View) => void;
  cursor: Cursor;
  setCursor: (cursor: Cursor) => void;
  empty?: boolean;
};

export function Calendar({ view, setView, cursor, setCursor, empty, ...pick }: Props) {
  const monday = cursor - (((cursor % 7) + 7) % 7);
  const days = view === "Day" ? [cursor] : [0, 1, 2, 3, 4, 5, 6].map((i) => monday + i);
  const range =
    view === "Month"
      ? new Date(Date.UTC(2026, dayParts(cursor).month, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
      : view === "Day"
        ? dayParts(cursor).full
        : `${dayParts(monday).dayMonth} to ${dayParts(monday + 6).dayMonth} 2026`;
  const step = view === "Day" ? 1 : view === "Week" ? 7 : 30;
  const none = empty || !VISITS.some((v) => days.includes(v.day));

  return (
    <section aria-label="Appointments calendar" className="glass min-w-0 p-4">
      <h2 className="text-xl font-bold">{view === "Week" ? "Weekly" : view === "Day" ? "Daily" : "Monthly"} appointments</h2>
      <div className="mt-3 mb-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Previous" onClick={() => setCursor(cursor - step)}>
          <ChevronLeft aria-hidden />
        </Button>
        <p aria-live="polite" className="min-w-40 text-center text-sm font-semibold">
          {range}
        </p>
        <Button variant="outline" size="icon" aria-label="Next" onClick={() => setCursor(cursor + step)}>
          <ChevronRight aria-hidden />
        </Button>
        <div role="group" aria-label="View" className="flex rounded-[10px] border border-border bg-field p-0.5 min-[900px]:ml-auto">
          {(["Day", "Week", "Month"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className="min-h-8 rounded-[8px] px-3 text-[13px] font-medium aria-pressed:bg-[#0b5cd5] aria-pressed:text-white max-md:min-h-10"
            >
              {v}
            </button>
          ))}
        </div>
        <Link href="/book" className={buttonVariants()}>
          <Plus aria-hidden />
          Add appointment
        </Link>
      </div>
      <div className="overflow-hidden rounded-[10px] bg-white">
        {none && view !== "Month" ? (
          <p className="px-4 py-16 text-center text-sm text-muted-foreground">
            No appointments in this period. Use Add appointment to book one.
          </p>
        ) : view === "Month" ? (
          <Month
            cursor={cursor}
            onDay={(d) => {
              setCursor(d);
              setView("Day");
            }}
          />
        ) : (
          <TimeGrid days={days} {...pick} />
        )}
      </div>
    </section>
  );
}
