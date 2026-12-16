import Link from "next/link";
import { z } from "zod";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

const health = z.object({
  oldest_seconds: z.number(),
  waiting: z.record(z.string(), z.number()),
  sent_day: z.number(),
  failed_day: z.number(),
  problem_accounts: z.array(z.object({ id: z.string(), name: z.string(), note: z.string() })),
  jobs: z.array(z.object({ name: z.string(), at: z.string().nullable(), status: z.string().nullable() })),
});

export default async function HealthPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_health");
  if (error) throw error;
  const h = health.parse(data);
  const rate = h.sent_day ? Math.round((h.failed_day / h.sent_day) * 100) : 0;

  return (
    <div className="flex flex-col gap-5 text-sm">
      <h1 className="text-2xl font-bold tracking-tight">Health</h1>
      <p role="status" className={h.oldest_seconds > 300 ? "text-destructive" : ""}>
        {h.oldest_seconds > 300
          ? `Jobs are stalled: the oldest has waited ${Math.round(h.oldest_seconds / 60)} minutes.`
          : "Jobs are keeping up."}
      </p>
      <section>
        <h2 className="mb-2 text-base font-bold">Waiting</h2>
        <ul>
          {Object.entries(h.waiting).map(([label, count]) => (
            <li key={label}>
              {label}: {count}
            </li>
          ))}
        </ul>
      </section>
      <p>
        Last 24 hours: {h.sent_day} messages, {h.failed_day} failed ({rate}%).
      </p>
      <section>
        <h2 className="mb-2 text-base font-bold">Numbers with a problem</h2>
        {h.problem_accounts.length === 0 && <p>None.</p>}
        <ul>
          {h.problem_accounts.map((a) => (
            <li key={a.id}>
              <Link href={`/platform/clinics/${a.id}`} className="underline">
                {a.name}
              </Link>
              : {a.note}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-2 text-base font-bold">Scheduled jobs, last run</h2>
        <ul>
          {h.jobs.map((j) => (
            <li key={j.name}>
              {j.name}: {j.at ? `${formatDateTime(j.at)}, ${j.status}` : "never"}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-muted-foreground">
          This shows that the schedule fired. A stall above means the app did not do the work.
        </p>
      </section>
    </div>
  );
}
