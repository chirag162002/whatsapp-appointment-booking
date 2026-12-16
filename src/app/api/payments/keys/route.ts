// Stores a clinic's Razorpay keys, so it runs on the server with the secret key.
import * as Sentry from "@sentry/nextjs";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { saveKeys } from "@/features/payments/service";
import { getViewer, requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/db/admin";
import { appUrl } from "@/lib/env";
import { checkKeys, RazorpayError, simulatorAllowed } from "@/lib/razorpay/client";

const keys = z.object({
  keyId: z.string().trim().regex(/^rzp_(test|live)_[A-Za-z0-9]+$/),
  keySecret: z.string().trim().min(8).max(200),
  webhookSecret: z.string().trim().min(8).max(200),
});

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }
  const viewer = await getViewer();
  if (!viewer) return new Response("Sign in first.", { status: 401 });
  const { membership } = await requireMember(["owner"]);
  if (membership.clinics.status !== "active") return new Response("Suspended", { status: 403 });
  const form = Object.fromEntries(await request.formData());
  const back = (result: string) =>
    NextResponse.redirect(new URL(`/settings/payments?result=${result}`, appUrl()), 303);

  try {
    if (form.simulate === "1") {
      if (!simulatorAllowed()) return new Response("Not found", { status: 404 });
      const secret = randomBytes(24).toString("hex");
      await saveKeys(createAdminClient(), membership.clinic_id, viewer.userId, {
        keyId: "simulator",
        keySecret: secret,
        webhookSecret: secret,
        mode: "simulator",
      });
      return back("saved");
    }
    const input = keys.safeParse(form);
    if (!input.success) return back("invalid");
    const mode = input.data.keyId.startsWith("rzp_live_") ? "live" : "test";
    await checkKeys({ ...input.data, mode });
    await saveKeys(createAdminClient(), membership.clinic_id, viewer.userId, { ...input.data, mode });
    return back("saved");
  } catch (error) {
    if (error instanceof RazorpayError) return back("refused");
    Sentry.captureException(error);
    return back("error");
  }
}
