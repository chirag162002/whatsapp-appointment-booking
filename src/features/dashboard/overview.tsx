// Page header and the week's four figures.
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({ sub, live, action }: { sub: string; live: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <p>{sub}</p>
          {live}
        </div>
      </div>
      {action}
    </header>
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

type Stat = { label: string; value: string; pair?: Pair; good?: "up" | "down" };

export function Stats(props: { appointments: Pair; patients: Pair; noShows: Pair; revenue: { value: string; pair: Pair } | null }) {
  const stats: Stat[] = [
    { label: "Appointments this week", value: props.appointments[0].toLocaleString("en-IN"), pair: props.appointments },
    { label: "Patients", value: props.patients[0].toLocaleString("en-IN"), pair: props.patients },
    { label: "Revenue this week", value: props.revenue?.value ?? "", pair: props.revenue?.pair },
    { label: "No-shows this week", value: String(props.noShows[0]), pair: props.noShows, good: "down" },
  ];
  return (
    <ul aria-label="This week" className="surface grid grid-cols-2 divide-border wide:grid-cols-4 wide:divide-x">
      {stats.map((s) => (
        <li key={s.label} className="px-4 py-3">
          <p className="text-[13px] text-muted-foreground">{s.label}</p>
          {s.pair ? (
            <>
              <p className="text-2xl font-bold tracking-tight">{s.value}</p>
              <Change now={s.pair[0]} before={s.pair[1]} good={s.good ?? "up"} />
            </>
          ) : (
            <p className="mt-1 text-[13px] text-muted-foreground">No permission. Ask your clinic owner.</p>
          )}
        </li>
      ))}
    </ul>
  );
}
