// Asks the job runner to work now, after the response is sent. Cron is the
// guarantee; this only makes a staff action reach the patient sooner.
import { after } from "next/server";
import { appUrl, serverEnv } from "@/lib/env";

export function kickJobs() {
  after(() =>
    fetch(`${appUrl()}/api/jobs/drain`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serverEnv("JOBS_SECRET")}` },
    }).catch(() => {}),
  );
}
