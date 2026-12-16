// For an uptime monitor. Says only whether the database answers and jobs keep up.
import * as Sentry from "@sentry/nextjs";
import { createAdminClient } from "@/lib/db/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  let ok = false;
  try {
    const { data, error } = await createAdminClient().rpc("queue_health");
    if (error) throw error;
    ok = data[0]!.oldest_seconds <= 300;
  } catch (error) {
    Sentry.captureException(error);
  }
  return Response.json({ status: ok ? "ok" : "degraded" }, { status: ok ? 200 : 503 });
}
