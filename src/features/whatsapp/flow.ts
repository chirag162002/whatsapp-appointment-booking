// The booking form inside WhatsApp: BRANCH_DOCTOR, DATE, SLOT, CONFIRM.
import { z } from "zod";
import {
  appointmentOf, catalogue, dayLabel, freeDays, freeTimes, must, summary, type Db,
} from "@/features/bot/data";
import { t, type Language } from "@/features/bot/replies";
import { readToken } from "@/lib/crypto";
import { serverEnv } from "@/lib/env";

const request = z.object({
  action: z.enum(["ping", "INIT", "BACK", "data_exchange"]),
  screen: z.string().optional(),
  flow_token: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});

const picked = z.object({ choice: z.string(), date: z.iso.date().optional(), start: z.string().optional() });

export class ExpiredFlow extends Error {}

/** Who the form belongs to. The token is signed by us when the form is sent. */
async function session(db: Db, token: string) {
  const data = readToken<{ c: string; p: string }>(serverEnv("FLOW_TOKEN_SECRET"), token);
  if (!data) throw new ExpiredFlow();
  const conversation = must(
    await db
      .from("conversations")
      .select("clinic_id, contact_id, contacts(language, clinics(status, pay_mode))")
      .eq("id", data.c)
      .maybeSingle(),
  );
  if (!conversation || conversation.contacts.clinics.status !== "active") throw new ExpiredFlow();
  const patient = must(
    await db.from("patients").select("id").eq("id", data.p).eq("contact_id", conversation.contact_id).maybeSingle(),
  );
  if (!patient) throw new ExpiredFlow();
  return {
    clinicId: conversation.clinic_id,
    contactId: conversation.contact_id,
    language: conversation.contacts.language as Language,
    patientId: patient.id,
    payMode: conversation.contacts.clinics.pay_mode,
  };
}

export async function handleFlow(db: Db, body: unknown): Promise<object> {
  const parsed = request.parse(body);
  if (parsed.action === "ping") return { data: { status: "active" } };
  // Meta reports a bad earlier response; acknowledge it.
  if (parsed.data?.error) return { data: { acknowledged: true } };

  const who = await session(db, parsed.flow_token ?? "");
  const options = await catalogue(db, who.clinicId);
  const combos = options.branches.flatMap((b) =>
    options.doctorsAt(b.id).flatMap((d) =>
      options.servicesOf(d.id, who.language).map((s) => ({
        id: `${b.id}:${d.id}:${s.id}`,
        title: d.display_name.slice(0, 30),
        description: `${s.name} · ${b.name} · ${s.fee}`.slice(0, 300),
      })),
    ),
  );
  const first = { screen: "BRANCH_DOCTOR", data: { choices: combos } };
  if (parsed.action !== "data_exchange") return first;

  const input = picked.safeParse(parsed.data);
  if (parsed.screen === "CONFIRM") {
    const id = String(parsed.data?.hold_id ?? "");
    const held = await appointmentOf(db, who.contactId, id);
    if (!held) return first;
    // A clinic that takes payment first leaves the place held; the chat sends the link.
    const account =
      who.payMode === "required" && held.fee_paise >= 100
        ? must(await db.from("razorpay_accounts").select("clinic_id").eq("clinic_id", who.clinicId).maybeSingle())
        : null;
    const confirmed = account ? { error: null } : await db.rpc("confirm_appointment", { p_id: id });
    if (confirmed.error && held.status !== "booked") {
      return { ...first, data: { ...first.data, error_message: t(who.language, "slots.taken") } };
    }
    return {
      screen: "SUCCESS",
      data: { extension_message_response: { params: { flow_token: parsed.flow_token, appointment_id: id } } },
    };
  }
  if (!input.success) return first;
  const { choice, date, start } = input.data;
  const [branchId, doctorId, serviceId] = choice.split(":") as [string, string, string];
  // Only what was offered: a form value is not proof of anything.
  if (!combos.some((c) => c.id === choice)) return first;

  if (parsed.screen === "BRANCH_DOCTOR") {
    const days = await freeDays(db, doctorId, branchId, who.language);
    if (!days.length) return { ...first, data: { ...first.data, error_message: t(who.language, "slots.none") } };
    return {
      screen: "DATE",
      data: { choice, dates: days.map((d) => ({ id: d, title: dayLabel(d, who.language) })) },
    };
  }

  const times = async (error?: string) => ({
    screen: "SLOT",
    data: {
      choice,
      date: date!,
      times: (await freeTimes(db, doctorId, branchId, date!, who.language)).map((s) => ({
        id: s.start,
        title: s.title,
        ...(s.description && { description: s.description }),
      })),
      ...(error && { error_message: error }),
    },
  });
  if (!date) return first;
  if (parsed.screen === "DATE") return times();

  // Going back and choosing again must not find the time taken by one's own hold.
  const mine = must(
    await db.from("appointments").select("id").eq("patient_id", who.patientId).eq("status", "held"),
  );
  for (const { id } of mine) {
    must(await db.rpc("cancel_by_patient", { p_appointment: id, p_contact: who.contactId }));
  }

  const held = await db.rpc("create_booking", {
    p_doctor: doctorId,
    p_branch: branchId,
    p_service: serviceId,
    p_patient: who.patientId,
    p_start: start!,
    p_source: "whatsapp",
    p_hold: true,
  });
  if (held.error) return times(t(who.language, "slots.taken"));
  const appointment = await appointmentOf(db, who.contactId, held.data);
  return {
    screen: "CONFIRM",
    data: { choice, hold_id: held.data, summary: summary(appointment!, who.language) },
  };
}
