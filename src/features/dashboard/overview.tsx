// Welcome banner and the four stat cards.
import { ArrowDown, ArrowUp, BedDouble, CalendarDays, IndianRupee, Users, type LucideIcon } from "lucide-react";
import { formatPaise } from "./format";
import { STATS } from "./sample";
import { Placeholder } from "./shell";

export function Banner({ name }: { name: string }) {
  return (
    <section aria-label="Welcome" className="relative overflow-hidden rounded-[14px] bg-linear-to-r from-[#e3eefd] to-[#c6dbfa]">
      <Placeholder
        label="Photo to add: a doctor with a patient (licensed)"
        className="absolute inset-y-0 right-0 w-1/2 bg-linear-to-l from-[#b3cdf6] to-transparent text-[#23406f] max-sm:hidden"
      />
      <div className="relative flex min-h-36 flex-col justify-center px-6 py-7 wide:min-h-52 wide:px-9">
        <p className="mb-2 w-fit rounded-[8px] bg-[#fdf0cc] px-2.5 py-1 text-xs font-semibold text-[#6b4a00]">
          Demo data, for design review
        </p>
        <h1 className="text-2xl font-bold tracking-tight wide:text-[40px]">Welcome, {name}</h1>
        <p className="mt-2 text-[15px] text-muted-foreground wide:text-lg">Your clinic, patients and day in one place.</p>
      </div>
    </section>
  );
}

function Change({ value, unit = "%" }: { value: number; unit?: string }) {
  const Icon = value < 0 ? ArrowDown : ArrowUp;
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
      <span className={`flex items-center font-semibold gap-0.5 ${value < 0 ? "text-destructive" : "text-[#146c3a]"}`}>
        <Icon aria-hidden className="size-3.5" />
        {value < 0 ? "down " : "up "}
        {Math.abs(value)}
        {unit}
      </span>
      vs last week
    </p>
  );
}

type Stat = { label: string; icon: LucideIcon; value: string; change: number; unit?: string; hidden?: boolean };

export function Stats({ money, empty }: { money: boolean; empty?: boolean }) {
  const stats: Stat[] = [
    { label: "Appointments", icon: CalendarDays, value: String(STATS.appointments.value), change: STATS.appointments.change },
    { label: "Active patients", icon: Users, value: STATS.patients.value.toLocaleString("en-IN"), change: STATS.patients.change },
    {
      label: "Revenue (this week)",
      icon: IndianRupee,
      value: formatPaise(STATS.revenuePaise.value),
      change: STATS.revenuePaise.change,
      hidden: !money,
    },
    { label: "Room utilisation", icon: BedDouble, value: `${STATS.rooms.value}%`, change: STATS.rooms.change, unit: " pts" },
  ];
  return (
    <ul className="grid grid-cols-2 gap-3 wide:grid-cols-4 wide:gap-4">
      {stats.map((s) => (
        <li key={s.label} className="glass flex items-start gap-3 !bg-[#e6f0ff]/75 p-4 wide:gap-4 wide:p-5">
          <span className="grid size-12 shrink-0 wide:size-14 place-items-center rounded-[12px] bg-[#dbe8fd] text-primary max-sm:hidden">
            <s.icon aria-hidden className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold wide:text-[15px]">{s.label}</p>
            {s.hidden ? (
              <p className="mt-1 text-[13px] text-muted-foreground">No permission. Ask your clinic owner.</p>
            ) : (
              <>
                <p className="text-[26px] leading-tight font-bold wide:text-[34px] tracking-tight">{empty ? "0" : s.value}</p>
                {empty ? (
                  <p className="text-[13px] text-muted-foreground">Nothing yet this week</p>
                ) : (
                  <Change value={s.change} unit={s.unit} />
                )}
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
