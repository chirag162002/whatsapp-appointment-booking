import { UserPlus } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { selectClass } from "@/features/desk/filters";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { listAppointments, type Row } from "@/features/desk/queries";
import { UndoProvider } from "@/features/desk/quick-actions";
import { Empty, Panel, Rows } from "@/features/desk/today";
import { requireMember } from "@/lib/auth";
import { istDay, todayIst } from "@/lib/time";

const nowMs = () => Date.now();
const heading = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export default async function TodayPage({ searchParams }: PageProps<"/">) {
  const { membership } = await requireMember();
  const today = todayIst();
  const date = z.iso.date().catch(today).parse((await searchParams).date);
  const rows = await listAppointments({ clinicId: membership.clinic_id, ...istDay(date) });
  const desk = membership.role !== "doctor";
  const now = nowMs();
  const of = (...statuses: Row["status"][]) => rows.filter((r) => statuses.includes(r.status));
  const groups = [
    ["Arrived", of("checked_in", "with_doctor"), "No one is waiting."],
    ["Booked", of("booked"), "No one else is expected."],
    ["Finished", of("completed", "no_show"), "Nothing finished yet."],
  ] as const;

  return (
    <UndoProvider>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{date === today ? "Today" : "Appointments"}</h1>
          <div className="flex flex-wrap items-center gap-x-3">
            <p className="text-[13px] text-muted-foreground">{heading(date)}</p>
            <LiveRefresh clinicId={membership.clinic_id} />
          </div>
        </div>
        {desk && (
          <Link href="/book?walkin=true" className={buttonVariants()}>
            <UserPlus aria-hidden />
            Walk-in
          </Link>
        )}
      </div>

      <form key={date} className="flex flex-wrap items-center gap-2">
        <input type="date" name="date" aria-label="Date" defaultValue={date} className={selectClass} />
        <Button type="submit" variant="outline">
          Show
        </Button>
        {date !== today && (
          <Link href="/" className="text-sm underline">
            Back to today
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        <Panel title="Nothing booked">
          <Empty>{desk ? "Use Add booking to book someone." : "Nothing on your list."}</Empty>
        </Panel>
      ) : (
        <>
          <ul aria-label="Counts" className="flex flex-wrap gap-x-4 gap-y-2">
            {(["booked", "checked_in", "completed", "no_show"] as const).map((status) => (
              <li key={status} className="flex items-center gap-1.5 text-sm font-semibold">
                <StatusBadge status={status} />
                {(status === "checked_in" ? of("checked_in", "with_doctor") : of(status)).length}
              </li>
            ))}
          </ul>
          {groups.map(([title, items, empty]) => (
            <Panel key={title} title={title} count={items.length}>
              {items.length ? <Rows rows={items} now={now} /> : <Empty>{empty}</Empty>}
            </Panel>
          ))}
        </>
      )}
    </UndoProvider>
  );
}
