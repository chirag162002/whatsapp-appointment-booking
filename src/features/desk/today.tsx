// The pieces of the Today screen.
import Link from "next/link";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/status-badge";
import { formatTime } from "@/lib/time";
import type { Row } from "./queries";
import { MoveButton } from "./quick-actions";

/** Each state has its own tint, so the day can be read at a glance. */
export const CARD: Partial<Record<Row["status"], string>> = {
  booked: "border-booked/25 bg-blue-soft/45",
  checked_in: "border-checked-in/30 bg-amber-soft/45",
  with_doctor: "border-with-doctor/25 bg-violet-soft/45",
  completed: "border-completed/25 bg-green-soft/45",
  no_show: "border-no-show/25 bg-red-soft/45",
};

export function Panel({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section aria-label={title} className="surface">
      <h2 className="flex items-center gap-2 border-b px-4 py-2.5 text-sm font-semibold">
        {title}
        {count !== undefined && <span className="font-normal text-muted-foreground">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="px-4 py-3 text-sm text-muted-foreground">{children}</p>
);

/** The next sensible step for a patient; a second, quieter one where there is one. */
function Actions({ row, late }: { row: Row; late: boolean }) {
  const who = { id: row.id, name: row.patients.name };
  if (row.status === "booked") {
    return (
      <>
        {late && <MoveButton {...who} to="no_show" label="No-show" variant="ghost" />}
        <MoveButton {...who} to="checked_in" label="Arrived" />
      </>
    );
  }
  if (row.status === "checked_in" || row.status === "with_doctor") {
    return <MoveButton {...who} to="completed" label="Done" />;
  }
  if (row.status === "no_show") return <MoveButton {...who} to="checked_in" label="Arrived" variant="outline" />;
  return null;
}

export function Rows({ rows, now }: { rows: Row[]; now: number }) {
  return (
    <ul className="flex flex-col gap-2 p-2.5">
      {rows.map((row) => {
        const late = row.status === "booked" && Date.parse(row.start_at) + row.delay_min * 60_000 < now;
        return (
          <li key={row.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-3.5 py-2.5 ${CARD[row.status] ?? ""}`}>
            <span className="w-[4.5rem] shrink-0 whitespace-nowrap text-sm font-semibold text-primary">
              {row.mode === "token" ? `#${row.token_no}` : formatTime(row.start_at)}
            </span>
            {/* Both lines are the link, so it is big enough to tap. */}
            <Link
              href={`/appointments/${row.id}`}
              aria-label={row.patients.name}
              className="group flex min-h-11 min-w-0 flex-1 basis-40 flex-col justify-center"
            >
              <span className="truncate text-sm font-medium group-hover:underline">{row.patients.name}</span>
              <span className="text-[13px] text-muted-foreground">
                {row.doctors.display_name} · {row.services.name_en}
                {late && <span className="font-medium text-no-show"> · Late</span>}
                {row.delay_min > 0 && ` · doctor ${row.delay_min} min behind`}
              </span>
            </Link>
            <StatusBadge status={row.status} />
            <span className="ml-auto flex gap-2">
              <Actions row={row} late={late} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
