// Stores the clinic's WhatsApp token, so it runs on the server with the secret key.
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ConnectError, connectAccount } from "@/features/whatsapp/connect";
import { getViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/db/admin";
import { appUrl } from "@/lib/env";

export const maxDuration = 60;

const id = z.string().trim().regex(/^\d{5,25}$/);
const input = z.object({
  wabaId: id,
  phoneNumberId: id,
  token: z.string().trim().min(20).max(1000),
  register: z.literal("on").optional(),
});

export async function POST(request: Request) {
  // Browsers send Origin on every POST; another site cannot forge ours.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }
  const membership = (await getViewer())?.membership;
  if (membership?.role !== "owner" || membership.clinics.status !== "active") {
    return new Response("Forbidden", { status: 403 });
  }
  const parsed = input.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return new Response("Check the three values copied from Meta.", { status: 422 });

  try {
    const { register, ...values } = parsed.data;
    await connectAccount(createAdminClient(), {
      ...values,
      clinicId: membership.clinic_id,
      register: register === "on",
    });
    return NextResponse.redirect(new URL("/settings/whatsapp", appUrl()), 303);
  } catch (error) {
    if (error instanceof ConnectError) return new Response(error.message, { status: 502 });
    Sentry.captureException(error);
    return new Response("Could not connect.", { status: 500 });
  }
}
