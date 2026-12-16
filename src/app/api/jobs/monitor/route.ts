import * as Sentry from "@sentry/nextjs";
import { must } from "@/features/bot/data";
import { sameText } from "@/lib/crypto";
import { createAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";

/** Every five minutes: reports stalls and failures to Sentry, which emails us. */
export async function POST(request: Request) {
  const given = request.headers.get("authorization") ?? "";
  if (!sameText(given, `Bearer ${serverEnv("JOBS_SECRET")}`)) {
    return new Response("Forbidden", { status: 401 });
  }
  // A missed check-in is itself the "jobs stopped" alert.
  const health = await Sentry.withMonitor(
    "job-monitor",
    async () => must(await createAdminClient().rpc("queue_health"))[0]!,
    { schedule: { type: "crontab", value: "*/5 * * * *" }, checkinMargin: 5, maxRuntime: 2 },
  );
  const alerts = [
    health.oldest_seconds > 300 && "Jobs are stalled",
    health.sent >= 20 && health.failed > health.sent * 0.05 && "More than 5% of sends are failing",
    health.problem_accounts > 0 && "A WhatsApp account needs attention",
  ].filter((a) => typeof a === "string");
  for (const alert of alerts) Sentry.captureMessage(alert, { level: "error", extra: health });
  return Response.json({ ...health, alerts });
}
