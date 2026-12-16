import Link from "next/link";
import { z } from "zod";
import { Filters, selectClass } from "@/features/desk/filters";
import { listAppointments, listResources, STATUS_LABELS } from "@/features/desk/queries";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { addDays, formatTime, istDay, todayIst, WEEKDAYS } from "@/lib/time";

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const { membership } = await requireMember();
  const params = await searchParams;
  const clinicId = membership.clinic_id;
  const view = params.view === "week" ? "week" : "day";
  const date = z.iso.date().safeParse(params.date).data ?? todayIst();
  const days = Array.from({ length: view === "week" ? 7 : 1 }, (_, i) => addDays(date, i));
  const range = { from: istDay(days[0]!).from, to: istDay(days.at(-1)!).to };

  const { doctors, branches } = await listResources(clinicId);
  const doctor = doctors.find((d) => d.id === params.doctor);
  const branch = branches.find((b) => b.id === params.branch);
  const supabase = await createClient();
  const [rows, off] = await Promise.all([
    listAppointments({ clinicId, ...range, doctorId: doctor?.id, branchId: branch?.id }),
    supabase
      .from("time_off")
      .select("id, doctor_id, branch_id, starts_at, ends_at")
      .eq("clinic_id", clinicId)
      .lt("starts_at", range.to)
      .gt("ends_at", range.from),
  ]);
  if (off.error) throw off.error;
  const away = off.data.filter(
    (t) =>
      (!doctor || !t.doctor_id || t.doctor_id === doctor.id) &&
      (!branch || !t.branch_id || t.branch_id === branch.id),
  );
  const names = new Map(doctors.map((d) => [d.id, d.display_name]));

  const link = (to: string) =>
    `/calendar?${new URLSearchParams({ date: to, view, doctor: doctor?.id ?? "", branch: branch?.id ?? "" })}`;
  const step = view === "week" ? 7 : 1;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
      <Filters
        doctors={doctors.map((d) => ({ id: d.id, name: d.display_name }))}
        branches={branches}
        doctorId={doctor?.id}
        branchId={branch?.id}
      >
        <input key={date} type="date" name="date" aria-label="Date" defaultValue={date} className={selectClass} />
        <select key={view} name="view" aria-label="View" defaultValue={view} className={selectClass}>
          <option value="day">Day</option>
          <option value="week">7 days</option>
        </select>
      </Filters>
      <nav className="flex gap-4 text-sm underline">
        <Link href={link(addDays(date, -step))}>Earlier</Link>
        <Link href={link(todayIst())}>Today</Link>
        <Link href={link(addDays(date, step))}>Later</Link>
      </nav>

      {days.map((day) => {
        const from = Date.parse(istDay(day).from);
        const to = Date.parse(istDay(day).to);
        const inDay = rows.filter((r) => {
          const at = Date.parse(r.start_at);
          return at >= from && at < to;
        });
        const closed = away.filter((t) => Date.parse(t.starts_at) < to && Date.parse(t.ends_at) > from);
        return (
          <section key={day}>
            <h2 className="mb-2 text-base font-bold">
              {WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]} {day}
            </h2>
            {closed.map((t) => (
              <p key={t.id} className="rounded-md bg-muted px-2 py-1 text-sm">
                {t.doctor_id ? `${names.get(t.doctor_id) ?? "Doctor"} on leave` : "Holiday"}
              </p>
            ))}
            {inDay.length === 0 && <p className="text-sm text-muted-foreground">No appointments.</p>}
            <ul className="divide-y text-sm">
              {inDay.map((r) => (
                <li key={r.id} className="flex flex-wrap gap-x-2 py-2">
                  <span className="w-20">
                    {r.mode === "token" ? `Token ${r.token_no}` : formatTime(r.start_at)}
                  </span>
                  <Link href={`/appointments/${r.id}`} className="underline">
                    {r.patients.name}
                  </Link>
                  <span className="text-muted-foreground">
                    {r.doctors.display_name} · {r.branches.name} · {STATUS_LABELS[r.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
