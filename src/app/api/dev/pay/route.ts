// Stands in for Razorpay's payment page while developing: it sends the webhook
// Razorpay would send. Off wherever messages are real.
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { storeRazorpayEvent } from "@/features/payments/service";
import { drain } from "@/features/whatsapp/worker";
import { getViewer, requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/db/admin";
import { appUrl } from "@/lib/env";
import { referenceOf, simulatorAllowed } from "@/lib/razorpay/client";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!simulatorAllowed() || !(await getViewer())) return new Response("Not found", { status: 404 });
  const { membership } = await requireMember(["owner", "receptionist"]);
  const id = z.uuid().safeParse((await request.formData()).get("id")).data;
  const db = createAdminClient();
  const payment = id
    ? await db
        .from("payments")
        .select("id, amount_paise, razorpay_link_id")
        .eq("id", id)
        .eq("clinic_id", membership.clinic_id)
        .eq("status", "created")
        .maybeSingle()
    : null;
  if (!payment?.data?.razorpay_link_id?.startsWith("plink_sim_")) {
    return new Response("Not found", { status: 404 });
  }
  await storeRazorpayEvent(
    db,
    membership.clinic_id,
    `sim_${randomUUID()}`,
    JSON.stringify({
      event: "payment_link.paid",
      payload: {
        payment_link: { entity: { id: payment.data.razorpay_link_id, reference_id: referenceOf(payment.data.id) } },
        payment: { entity: { id: `pay_sim_${randomUUID()}`, amount: payment.data.amount_paise } },
      },
    }),
  );
  await drain(db);
  return NextResponse.redirect(new URL(`/dev/pay/${id}`, appUrl()), 303);
}
