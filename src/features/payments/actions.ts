"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";

const id = z.object({ id: z.uuid() });
/** Typed in rupees, kept in paise. */
const rupees = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,2})?$/)
  .transform((v) => Math.round(Number(v) * 100));

export async function recordPayment(_: ActionState, form: FormData) {
  return run(
    id.extend({ method: z.enum(["cash", "upi", "card"]), amount: rupees }),
    form,
    (db, i) => db.rpc("record_desk_payment", { p_appointment: i.id, p_method: i.method, p_amount: i.amount }),
    "Payment recorded.",
  );
}

export async function sendPaymentLink(_: ActionState, form: FormData) {
  return run(id, form, (db, i) => db.rpc("request_payment_link", { p_appointment: i.id }), "Sending the link.");
}

export async function refundPayment(_: ActionState, form: FormData) {
  return run(
    id.extend({ amount: rupees, sure: z.literal("on") }),
    form,
    (db, i) => db.rpc("request_refund", { p_payment: i.id, p_amount: i.amount }),
    "Refund recorded.",
  );
}

export async function resolvePayment(_: ActionState, form: FormData) {
  return run(id, form, (db, i) => db.rpc("resolve_payment", { p_payment: i.id }), "Done.");
}

export async function savePayMode(_: ActionState, form: FormData) {
  return run(
    z.object({ mode: z.enum(["clinic", "optional", "required"]) }),
    form,
    (db, i, clinic) => db.rpc("save_pay_mode", { p_clinic: clinic, p_mode: i.mode }),
    "Saved.",
  );
}
