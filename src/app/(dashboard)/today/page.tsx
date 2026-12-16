import { UserPlus } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { listAppointments, type Row } from "@/features/desk/queries";
import { UndoProvider } from "@/features/desk/quick-actions";
import { Empty, Panel, Rows } from "@/features/desk/today";
import { WaitingForStaff } from "@/features/desk/waiting";
import { requireMember } from "@/lib/auth";
import { istDay, todayIst } from "@/lib/time";

const COUNTED = ["booked", "checked_in", "with_doctor", "completed", "no_show"] as const;

const nowMs = () => Date.now();
const longDate = () =>
  new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

/** Each doctor with patients today: who they are behind on. */
function doctorsToday(rows: Row[]) {
  const byId = new Map<string, { name: string; delay: number; waiting: number }>();
  for (const r of rows) {
    const d = byId.get(r.doctor_id) ?? { name: r.doctors.display_name, delay: 0, waiting: 0 };
    d.delay = Math.max(d.delay, r.delay_min);
    if (r.status === "checked_in") d.waiting += 1;
    byId.set(r.doctor_id, d);
  }
  return [...byId.entries()];
}

export default async function TodayPage() {
  const { membership } = await requireMember();
  const rows = await listAppointments({ clinicId: membership.clinic_id, ...istDay(todayIst()) });
  const desk = membership.role !== "doctor";
  const now = nowMs();
  const of = (status: Row["status"]) => rows.filter((r) => r.status === status);
  const serving = of("with_doctor");
  const waiting = of("checked_in");
  const next = of("booked");
  const done = rows.filter((r) => r.status === "completed" || r.status === "no_show");
  const list = (items: Row[], empty: string) =>
    items.length ? <Rows rows={items} now={now} /> : <Empty>{empty}</Empty>;

  return (
    <UndoProvider>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Today</h1>
          <div className="flex flex-wrap items-center gap-x-3">
            <p className="text-[13px] text-muted-foreground">{longDate()}</p>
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

      {rows.length === 0 ? (
        <Panel title="Nothing booked">
          <Empty>{desk ? "Use Walk-in above, or Book in the menu." : "Nothing on your list today."}</Empty>
        </Panel>
      ) : (
        <>
          <ul aria-label="Counts" className="flex flex-wrap gap-x-4 gap-y-2">
            {COUNTED.map((status) => (
              <li key={status} className="flex items-center gap-1.5 text-sm font-semibold">
                <StatusBadge status={status} />
                {of(status).length}
              </li>
            ))}
          </ul>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <Panel title="Now serving" count={serving.length}>
                {list(serving, "No one is with a doctor.")}
              </Panel>
              <Panel title="Waiting" count={waiting.length}>
                {list(waiting, "No one is waiting.")}
              </Panel>
              <Panel title="Next up" count={next.length}>
                {list(next, "No more bookings to arrive.")}
              </Panel>
              {done.length > 0 && (
                <details className="surface rounded-lg">
                  <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold max-md:min-h-11">
                    Done today <span className="font-normal text-muted-foreground">{done.length}</span>
                  </summary>
                  <div className="border-t">
                    <Rows rows={done} now={now} />
                  </div>
                </details>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <Panel title="Doctors">
                <ul className="divide-y">
                  {doctorsToday(rows).map(([id, d]) => (
                    <li key={id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{d.name}</span>
                        <span className="text-[13px] text-muted-foreground">{d.waiting} waiting</span>
                      </span>
                      {d.delay > 0 ? (
                        <span className="text-[13px] font-medium text-checked-in">{d.delay} min late</span>
                      ) : (
                        <span className="text-[13px] text-muted-foreground">On time</span>
                      )}
                    </li>
                  ))}
                </ul>
                <Link href="/queue" className="block border-t px-4 py-2.5 text-sm text-primary max-md:min-h-11">
                  Announce a delay
                </Link>
              </Panel>
              {desk && <WaitingForStaff clinicId={membership.clinic_id} />}
            </div>
          </div>
        </>
      )}
      {rows.length === 0 && desk && <WaitingForStaff clinicId={membership.clinic_id} />}
    </UndoProvider>
  );
}
