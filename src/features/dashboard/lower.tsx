"use client";

// Patient list, revenue trend and room availability.
import { ArrowRight, BedDouble } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatPaise } from "./format";
import { LISTS, REVENUE, ROOMS } from "./sample";

const PILL: Record<string, string> = {
  "Checked in": "bg-[#def5e7] text-[#0f4f2b]",
  "With doctor": "bg-[#dceafd] text-[#0b3f94]",
  Booked: "bg-[#e7edf6] text-[#2c3f63]",
  "Follow-up due": "bg-[#ece7fd] text-[#3b2a85]",
  Missed: "bg-[#fde8e6] text-[#8f1d14]",
};

export function PatientList({ empty }: { empty?: boolean }) {
  const [tab, setTab] = useState<keyof typeof LISTS>("Recent");
  return (
    <section aria-label="Patient list" className="glass p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Patient list</h2>
        <Link href="/patients" className="flex min-h-8 items-center gap-1 text-[13px] max-md:min-h-11 font-semibold text-primary hover:underline">
          View all <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <div role="group" aria-label="Which patients" className="mt-2 flex gap-1">
        {(Object.keys(LISTS) as (keyof typeof LISTS)[]).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className="min-h-8 rounded-[8px] px-3 text-[13px] aria-pressed:bg-[#dceafd] aria-pressed:font-semibold aria-pressed:text-[#0b3f94] max-md:min-h-11"
          >
            {t}
          </button>
        ))}
      </div>
      {empty ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No patients yet. They appear after the first booking.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border rounded-[10px] bg-white px-3">
          {LISTS[tab].map(([name, detail, status]) => (
            <li key={name} className="flex items-center gap-3 py-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#dceafd] text-xs font-bold text-[#0b3f94]">
                {name.split(" ").map((w) => w[0]).join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{name}</span>
                <span className="block truncate text-xs text-muted-foreground">{detail}</span>
              </span>
              <span className={`rounded-[8px] px-2 py-1 text-xs font-semibold whitespace-nowrap ${PILL[status]}`}>{status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const W = 320;
const H = 180;
const LEFT = 40;

function Chart({ points }: { points: readonly (readonly [string, number])[] }) {
  const values = points.map((p) => p[1]);
  const low = Math.floor(Math.min(...values) / 5_000_000) * 5_000_000;
  const high = Math.ceil(Math.max(...values) / 5_000_000) * 5_000_000;
  const x = (i: number) => LEFT + (i * (W - LEFT - 8)) / (points.length - 1);
  const y = (v: number) => 8 + ((high - v) * (H - 34)) / (high - low);
  const line = points.map(([, v], i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join(" ");
  const ticks = [low, (low + high) / 2, high];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Money received each week, rising" className="w-full">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={LEFT} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#d8e2f3" />
          <text x={LEFT - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#475a7c">
            {`₹${(t / 10_000_000).toFixed(1)}L`}
          </text>
        </g>
      ))}
      <path d={`${line} L${x(points.length - 1)} ${H - 26} L${LEFT} ${H - 26} Z`} fill="#0b5cd5" opacity="0.12" />
      <path d={line} fill="none" stroke="#0b5cd5" strokeWidth="2" />
      {points.map(([week, v], i) => (
        <g key={week}>
          <circle cx={x(i)} cy={y(v)} r="3.5" fill="#fff" stroke="#0b5cd5" strokeWidth="2">
            <title>{`Week of ${week}: ${formatPaise(v)}`}</title>
          </circle>
          {(points.length - 1 - i) % 2 === 0 && (
            <text x={x(i)} y={H - 10} textAnchor={i === points.length - 1 ? "end" : "middle"} fontSize="10" fill="#475a7c">
              {week}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function RevenueTrend({ allowed, empty }: { allowed: boolean; empty?: boolean }) {
  const [weeks, setWeeks] = useState(8);
  const points = REVENUE.slice(-weeks);
  const total = points.reduce((sum, p) => sum + p[1], 0);
  const half = weeks / 2;
  const sum = (list: typeof points) => list.reduce((s, p) => s + p[1], 0);
  const change = Math.round((sum(points.slice(half)) / sum(points.slice(0, half)) - 1) * 100);
  return (
    <section aria-label="Revenue trend" className="glass p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Revenue trend</h2>
        <select
          aria-label="Period"
          value={weeks}
          onChange={(e) => setWeeks(Number(e.target.value))}
          className="h-9 rounded-[10px] border border-border bg-field px-2 text-[13px]"
        >
          <option value={8}>Last 8 weeks</option>
          <option value={4}>Last 4 weeks</option>
        </select>
      </div>
      {!allowed ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No permission. Ask your clinic owner.</p>
      ) : empty ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
      ) : (
        <>
          <p className="mt-1 text-[26px] font-bold tracking-tight">{formatPaise(total)}</p>
          <p className="mb-2 text-[13px] text-muted-foreground">
            <span className={`font-semibold ${change < 0 ? "text-destructive" : "text-[#146c3a]"}`}>
              {change < 0 ? "down" : "up"} {Math.abs(change)}%
            </span>{" "}
            vs the {half} weeks before
          </p>
          <div className="rounded-[10px] bg-white p-2">
            <Chart points={points} />
          </div>
        </>
      )}
    </section>
  );
}

export function Rooms() {
  return (
    <section aria-label="Room availability" className="glass p-4 md:col-span-2 wide:col-span-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Room availability</h2>
        <p className="flex gap-3 text-xs">
          {[["#168a4a", "Available"], ["#0b5cd5", "In use"]].map(([colour, label]) => (
            <span key={label} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full" style={{ background: colour }} />
              {label}
            </span>
          ))}
        </p>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3 wide:grid-cols-2">
        {ROOMS.map(([room, busy]) => (
          <li
            key={room}
            className={`flex items-center gap-2.5 rounded-[10px] px-3 py-3.5 ${busy ? "bg-[#dceafd] text-[#0b3f94]" : "bg-[#def5e7] text-[#0f4f2b]"}`}
          >
            <BedDouble aria-hidden className="size-5 shrink-0" />
            <span className="text-[13px] leading-tight">
              <span className="block font-bold">{room}</span>
              {busy ? "In use" : "Available"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
