// Stores a clinic's token, so it runs on the server with the secret key.
// Two callers: the owner after Embedded Signup, and the platform admin by hand.
import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ConnectError, connectAccount, exchangeCode } from "@/features/whatsapp/connect";
import { getViewer, requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/db/admin";
import { appUrl } from "@/lib/env";

export const maxDuration = 60;

const id = z.string().regex(/^\d{5,25}$/);
const embedded = z.object({ code: z.string().min(10).max(2000), wabaId: id, phoneNumberId: id });
const manual = z.object({
  clinicId: z.uuid(),
  wabaId: id,
  phoneNumberId: id,
  token: z.string().trim().min(20).max(1000),
});

export async function POST(request: Request) {
  // Browsers send Origin on every POST; another site cannot forge ours.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const form = request.headers.get("content-type")?.includes("form");
  const body = form ? Object.fromEntries(await request.formData()) : await request.json();

  try {
    if (form) {
      if (!viewer.isPlatformAdmin) return new Response("Forbidden", { status: 403 });
      const input = manual.parse(body);
      await connectAccount(createAdminClient(), { ...input, register: false });
      return NextResponse.redirect(new URL(`/platform/clinics/${input.clinicId}?whatsapp=connected`, appUrl()), 303);
    }
    const { membership } = await requireMember(["owner"]);
    if (membership.clinics.status !== "active") return new Response("Suspended", { status: 403 });
    const input = embedded.parse(body);
    await connectAccount(createAdminClient(), {
      clinicId: membership.clinic_id,
      wabaId: input.wabaId,
      phoneNumberId: input.phoneNumberId,
      token: await exchangeCode(input.code),
      register: true,
    });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ConnectError) return new Response(error.message, { status: 502 });
    if (error instanceof z.ZodError) return new Response("Check the details.", { status: 422 });
    Sentry.captureException(error);
    return new Response("Could not connect.", { status: 500 });
  }
}
