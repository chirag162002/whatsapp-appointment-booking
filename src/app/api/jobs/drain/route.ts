import { drain } from "@/features/whatsapp/worker";
import { sameText } from "@/lib/crypto";
import { createAdminClient } from "@/lib/db/admin";
import { serverEnv } from "@/lib/env";

export const maxDuration = 60;

export async function POST(request: Request) {
  const given = request.headers.get("authorization") ?? "";
  if (!sameText(given, `Bearer ${serverEnv("JOBS_SECRET")}`)) {
    return new Response("Forbidden", { status: 401 });
  }
  await drain(createAdminClient());
  return new Response("OK");
}
