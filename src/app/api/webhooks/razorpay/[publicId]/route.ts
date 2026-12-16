import { after } from "next/server";
import { z } from "zod";
import { accountOf, storeRazorpayEvent } from "@/features/payments/service";
import { drain } from "@/features/whatsapp/worker";
import { createAdminClient } from "@/lib/db/admin";
import { validSignature } from "@/lib/razorpay/client";

export const maxDuration = 60;

export async function POST(request: Request, { params }: RouteContext<"/api/webhooks/razorpay/[publicId]">) {
  const id = z.uuid().safeParse((await params).publicId).data;
  if (!id) return new Response("Not found", { status: 404 });
  const raw = await request.text();
  const db = createAdminClient();
  const found = await db.from("razorpay_accounts").select("clinic_id").eq("public_id", id).maybeSingle();
  if (found.error) throw found.error;
  const account = found.data && (await accountOf(db, found.data.clinic_id));
  if (!account || !validSignature(raw, request.headers.get("x-razorpay-signature"), account.webhookSecret)) {
    return new Response("Bad signature", { status: 401 });
  }
  const eventId = request.headers.get("x-razorpay-event-id");
  if (!eventId) return new Response("No event id", { status: 400 });
  // Saved, then answered at once: Razorpay waits only five seconds.
  await storeRazorpayEvent(db, found.data!.clinic_id, eventId, raw);
  after(() => drain(db));
  return new Response("OK");
}
