import { ChevronLeft, ChevronRight, UserPlus } from "lucide-react";
import Link from "next/link";
import { z } from "zod";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { DoctorsOfDay, MonthPicker } from "@/features/desk/day-panel";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { listAppointments, type Row } from "@/features/desk/queries";
import { UndoProvider } from "@/features/desk/quick-actions";
import { Empty, Panel, Rows } from "@/features/desk/today";
import { requireMember } from "@/lib/auth";
import { addDays, istDay, todayIst } from "@/lib/time";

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3">
          <h1 className="text-3xl font-bold tracking-tight">{date === today ? "Today" : "Appointments"}</h1>
          <LiveRefresh clinicId={membership.clinic_id} />
        </div>
        {desk && (
          <Link href="/book?walkin=true" className={buttonVariants()}>
            <UserPlus aria-hidden />
            Walk-in
          </Link>
        )}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] wide:gap-4">
        <aside className="surface max-lg:order-last">
          <MonthPicker date={date} today={today} />
          <DoctorsOfDay rows={rows} />
        </aside>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="surface flex flex-wrap items-center gap-2 p-2.5">
            <h2 className="px-2 text-base font-bold">{heading(date)}</h2>
            {[-1, 1].map((step) => (
              <Link
                key={step}
                href={`/?date=${addDays(date, step)}`}
                aria-label={step < 0 ? "Day before" : "Day after"}
                className={buttonVariants({ variant: "ghost", size: "icon" })}
              >
                {step < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
              </Link>
            ))}
            {date !== today && (
              <Link href="/" className={buttonVariants({ variant: "outline" })}>
                Back to today
              </Link>
            )}
            {rows.length > 0 && (
              <ul aria-label="Counts" className="ml-auto flex flex-wrap gap-x-3 gap-y-2 px-2">
                {(["booked", "checked_in", "completed", "no_show"] as const).map((status) => (
                  <li key={status} className="flex items-center gap-1.5 text-sm font-semibold">
                    <StatusBadge status={status} />
                    {(status === "checked_in" ? of("checked_in", "with_doctor") : of(status)).length}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {rows.length === 0 ? (
            <Panel title="Nothing booked">
              <Empty>{desk ? "Use Add booking to book someone." : "Nothing on your list."}</Empty>
            </Panel>
          ) : (
            groups.map(([title, items, empty]) => (
              <Panel key={title} title={title} count={items.length}>
                {items.length ? <Rows rows={items} now={now} /> : <Empty>{empty}</Empty>}
              </Panel>
            ))
          )}
        </div>
      </div>
    </UndoProvider>
  );
}
