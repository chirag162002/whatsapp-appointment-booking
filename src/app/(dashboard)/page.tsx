import Link from "next/link";
import { WaitingForStaff } from "@/features/desk/waiting";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { listAppointments, STATUS_LABELS } from "@/features/desk/queries";
import { requireMember } from "@/lib/auth";
import { formatTime, istDay, todayIst } from "@/lib/time";

const COUNTED = ["booked", "checked_in", "with_doctor", "completed", "no_show"] as const;

export default async function TodayPage() {
  const { membership } = await requireMember();
  const rows = await listAppointments({ clinicId: membership.clinic_id, ...istDay(todayIst()) });
  const next = rows.filter((r) => r.status === "checked_in" || r.status === "booked").slice(0, 5);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Today</h1>
      <LiveRefresh clinicId={membership.clinic_id} />
      {membership.role !== "doctor" && <WaitingForStaff clinicId={membership.clinic_id} />}
      {rows.length === 0 ? (
        <p className="text-sm">
          No bookings today.{" "}
          {membership.role !== "doctor" && (
            <Link href="/book" className="underline">
              Book one
            </Link>
          )}
        </p>
      ) : (
        <dl className="flex flex-wrap gap-2">
          {COUNTED.map((status) => (
            <div key={status} className="rounded-lg border px-3 py-2">
              <dt className="text-xs text-muted-foreground">{STATUS_LABELS[status]}</dt>
              <dd className="text-lg font-semibold">
                {rows.filter((r) => r.status === status).length}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {next.length > 0 && (
        <section>
          <h2 className="mb-1 font-medium">Next patients</h2>
          <ul className="divide-y text-sm">
            {next.map((r) => (
              <li key={r.id} className="py-2">
                <Link href={`/appointments/${r.id}`} className="underline">
                  {r.patients.name}
                </Link>{" "}
                · {r.mode === "token" ? `Token ${r.token_no}` : formatTime(r.start_at)} ·{" "}
                {r.doctors.display_name} · {STATUS_LABELS[r.status]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
