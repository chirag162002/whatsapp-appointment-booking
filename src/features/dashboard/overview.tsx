// Welcome banner and the four stat cards.
import { ArrowDown, ArrowUp, CalendarDays, IndianRupee, UserX, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Placeholder } from "@/components/shell";

export function Banner({ clinic, date, children }: { clinic: string; date: string; children?: ReactNode }) {
  return (
    <section aria-label="Welcome" className="glass relative overflow-hidden">
      <Placeholder
        label="Photo to add: a doctor with a patient (licensed)"
        className="absolute inset-y-0 right-0 w-2/5 bg-linear-to-l from-blue-soft to-transparent text-muted-foreground max-sm:hidden"
      />
      <div className="relative flex min-h-32 flex-col justify-center px-6 py-6 wide:min-h-44 wide:px-9">
        <h1 className="text-2xl font-bold tracking-tight sm:max-w-[58%] wide:text-[36px] wide:leading-tight">
          Welcome to {clinic}
        </h1>
        <p className="mt-2 text-[15px] text-muted-foreground wide:text-lg">{date}</p>
        {children}
      </div>
    </section>
  );
}

type Pair = readonly [now: number, before: number];

/** `good` says which direction is welcome: more visits, fewer no-shows. */
function Change({ now, before, good }: { now: number; before: number; good: "up" | "down" }) {
  if (now === before) return <p className="text-[13px] text-muted-foreground">Same as last week</p>;
  if (before === 0) return <p className="text-[13px] text-muted-foreground">None last week</p>;
  const up = now > before;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-[13px] text-muted-foreground">
      <span className={`flex items-center gap-0.5 font-semibold ${up === (good === "up") ? "text-completed" : "text-destructive"}`}>
        <Icon aria-hidden className="size-3.5" />
        {up ? "up " : "down "}
        {Math.round((Math.abs(now - before) / before) * 100)}%
      </span>
      vs last week
    </p>
  );
}

type Stat = { label: string; icon: LucideIcon; value: string; pair?: Pair; good?: "up" | "down" };

export function Stats(props: { appointments: Pair; patients: Pair; noShows: Pair; revenue: { value: string; pair: Pair } | null }) {
  const stats: Stat[] = [
    { label: "Appointments this week", icon: CalendarDays, value: props.appointments[0].toLocaleString("en-IN"), pair: props.appointments },
    { label: "Patients", icon: Users, value: props.patients[0].toLocaleString("en-IN"), pair: props.patients },
    { label: "Revenue this week", icon: IndianRupee, value: props.revenue?.value ?? "", pair: props.revenue?.pair },
    { label: "No-shows this week", icon: UserX, value: String(props.noShows[0]), pair: props.noShows, good: "down" },
  ];
  return (
    <ul aria-label="This week" className="grid grid-cols-2 gap-3 wide:grid-cols-4 wide:gap-4">
      {stats.map((s) => (
        <li key={s.label} className="glass flex items-start gap-3 p-4 wide:gap-4 wide:p-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-[12px] bg-blue-soft text-booked max-sm:hidden wide:size-14">
            <s.icon aria-hidden className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold wide:text-sm">{s.label}</p>
            {s.pair ? (
              <>
                <p className="text-[26px] leading-tight font-bold tracking-tight wide:text-[32px]">{s.value}</p>
                <Change now={s.pair[0]} before={s.pair[1]} good={s.good ?? "up"} />
              </>
            ) : (
              <p className="mt-1 text-[13px] text-muted-foreground">No permission. Ask your clinic owner.</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
