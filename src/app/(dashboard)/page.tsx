import { z } from "zod";
import { DashboardCalendar } from "@/features/dashboard/dashboard";
import { formatPaise } from "@/features/dashboard/format";
import { Doctors, PatientList, RevenueTrend, type DoctorDay } from "@/features/dashboard/lower";
import { Banner, Stats } from "@/features/dashboard/overview";
import { daysShown, listVisits, patientLists, weeklyRevenue, weekStats, type Visit } from "@/features/dashboard/queries";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { WaitingForStaff } from "@/features/desk/waiting";
import { requireMember } from "@/lib/auth";
import { todayIst } from "@/lib/time";

const params = z.object({
  view: z.enum(["day", "week", "month"]).nullable().catch(null),
  date: z.iso.date().catch(() => todayIst()),
});

const longDate = () =>
  new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });

function doctorsToday(visits: Visit[]) {
  const byId = new Map<string, DoctorDay>();
  for (const v of visits) {
    const d = byId.get(v.doctor_id) ?? { id: v.doctor_id, name: v.doctors.display_name, waiting: 0, booked: 0, delay: 0 };
    d.delay = Math.max(d.delay, v.delay_min);
    if (v.status === "checked_in") d.waiting += 1;
    if (v.status === "booked") d.booked += 1;
    byId.set(v.doctor_id, d);
  }
  return [...byId.values()];
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const { membership } = await requireMember();
  const clinic = membership.clinic_id;
  const { view, date } = params.parse(await searchParams);
  const today = todayIst();
  // With no view chosen a phone shows the day and a laptop the week, which holds it.
  const days = { day: daysShown("day", date), week: daysShown("week", date), month: daysShown("month", date) };
  const money = membership.role !== "doctor";

  const [visits, todays, stats, weeks] = await Promise.all([
    listVisits(clinic, days[view ?? "week"]),
    listVisits(clinic, [today]),
    weekStats(clinic),
    money ? weeklyRevenue(clinic) : null,
  ]);
  const lists = await patientLists(clinic, todays);
  const revenue = weeks && {
    value: formatPaise(weeks.at(-1)!.paise),
    pair: [weeks.at(-1)!.paise, weeks.at(-2)!.paise] as const,
  };

  return (
    <>
      <Banner clinic={membership.clinics.name} date={longDate()}>
        <LiveRefresh clinicId={clinic} />
      </Banner>
      {money && <WaitingForStaff clinicId={clinic} />}
      <Stats {...stats} revenue={revenue} />
      <DashboardCalendar
        view={view}
        date={date}
        today={today}
        visits={visits}
        days={days}
        role={membership.role}
      />
      <div className="grid gap-4 md:grid-cols-2 wide:grid-cols-3">
        <PatientList lists={lists} />
        <RevenueTrend weeks={weeks} />
        <Doctors doctors={doctorsToday(todays)} />
      </div>
    </>
  );
}
