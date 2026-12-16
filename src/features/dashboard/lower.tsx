"use client";

// Patient list, revenue trend and today's doctors.
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import type { Status } from "@/features/desk/status";
import { dayParts, formatPaise } from "./format";
import type { Person } from "./queries";

type Lists = Record<"Today" | "Follow-ups" | "At risk", Person[]>;
const EMPTY: Record<keyof Lists, string> = {
  Today: "No one is booked today.",
  "Follow-ups": "No follow-ups are due.",
  "At risk": "No missed visits in the last 30 days.",
};
const more = "flex min-h-8 items-center gap-1 text-[13px] font-semibold text-primary hover:underline max-md:min-h-11";
const none = "py-10 text-center text-sm text-muted-foreground";

export function PatientList({ lists }: { lists: Lists }) {
  const [tab, setTab] = useState<keyof Lists>("Today");
  return (
    <section aria-label="Patient list" className="surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Patient list</h2>
        <Link href="/patients" className={more}>
          View all <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <div role="group" aria-label="Which patients" className="mt-2 flex gap-1">
        {(Object.keys(lists) as (keyof Lists)[]).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className="min-h-8 rounded-sm px-3 text-[13px] aria-pressed:bg-blue-soft aria-pressed:font-semibold aria-pressed:text-booked max-md:min-h-11"
          >
            {t}
          </button>
        ))}
      </div>
      {lists[tab].length === 0 ? (
        <p className={none}>{EMPTY[tab]}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {lists[tab].map((p) => (
            <li key={p.id}>
              <Link href={`/patients/${p.id}`} className="group flex min-h-12 items-center gap-3 py-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-soft text-xs font-bold text-booked">
                  {p.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold group-hover:underline">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.detail}</span>
                </span>
                {p.status === "due" ? (
                  <span className="rounded-sm bg-violet-soft px-2 py-1 text-xs font-semibold whitespace-nowrap text-with-doctor">
                    Follow-up due
                  </span>
                ) : (
                  <StatusBadge status={p.status as Status} />
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const W = 320;
const H = 180;
const LEFT = 44;
const axis = (paise: number) =>
  paise >= 10_000_000 ? `₹${(paise / 10_000_000).toFixed(1)}L` : `₹${Math.round(paise / 100_000)}k`;

type Week = { start: string; paise: number };

function Chart({ points }: { points: Week[] }) {
  const high = Math.max(...points.map((p) => p.paise));
  const x = (i: number) => LEFT + (i * (W - LEFT - 8)) / (points.length - 1);
  const y = (v: number) => 8 + ((high - v) * (H - 34)) / high;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.paise)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Money received each week" className="w-full">
      {[0, high / 2, high].map((t) => (
        <g key={t}>
          <line x1={LEFT} x2={W - 8} y1={y(t)} y2={y(t)} stroke="var(--border)" />
          <text x={LEFT - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="var(--muted-foreground)">
            {axis(t)}
          </text>
        </g>
      ))}
      <path d={`${line} L${x(points.length - 1)} ${H - 26} L${LEFT} ${H - 26} Z`} fill="var(--primary)" opacity="0.12" />
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth="2" />
      {points.map((p, i) => (
        <g key={p.start}>
          <circle cx={x(i)} cy={y(p.paise)} r="3.5" fill="var(--field)" stroke="var(--primary)" strokeWidth="2">
            <title>{`Week of ${dayParts(p.start).dayMonth}: ${formatPaise(p.paise)}`}</title>
          </circle>
          {(points.length - 1 - i) % 2 === 0 && (
            <text x={x(i)} y={H - 10} textAnchor={i === points.length - 1 ? "end" : "middle"} fontSize="10" fill="var(--muted-foreground)">
              {dayParts(p.start).dayMonth}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function RevenueTrend({ weeks }: { weeks: Week[] | null }) {
  const [count, setCount] = useState(8);
  const points = weeks?.slice(-count) ?? [];
  const total = points.reduce((sum, p) => sum + p.paise, 0);
  return (
    <section aria-label="Revenue trend" className="surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold">Revenue trend</h2>
        <select
          aria-label="Period"
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          className="h-9 rounded-md border border-border bg-field px-2 text-[13px]"
        >
          <option value={8}>Last 8 weeks</option>
          <option value={4}>Last 4 weeks</option>
        </select>
      </div>
      {!weeks ? (
        <p className={none}>No permission. Ask your clinic owner.</p>
      ) : total === 0 ? (
        <p className={none}>No payments recorded in this period.</p>
      ) : (
        <>
          <p className="mt-1 mb-2 text-2xl font-bold tracking-tight">{formatPaise(total)}</p>
          <div className="rounded-md bg-field p-2">
            <Chart points={points} />
          </div>
        </>
      )}
    </section>
  );
}

export type DoctorDay = { id: string; name: string; waiting: number; booked: number; delay: number };

export function Doctors({ doctors }: { doctors: DoctorDay[] }) {
  return (
    <section aria-label="Doctors today" className="surface p-4 md:col-span-2 wide:col-span-1">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">Doctors today</h2>
        <Link href="/queue" className={more}>
          Queue <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {doctors.length === 0 && <p className={none}>No appointments today.</p>}
      <ul className="mt-3 grid gap-2.5">
        {doctors.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2.5 text-[13px]">
            <span className="min-w-0">
              <span className="block truncate font-bold">{d.name}</span>
              {d.waiting} waiting, {d.booked} still to arrive
            </span>
            <span className={`shrink-0 font-semibold ${d.delay > 0 ? "text-checked-in" : "text-completed"}`}>
              {d.delay > 0 ? `${d.delay} min late` : "On time"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
