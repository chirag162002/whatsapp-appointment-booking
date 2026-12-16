"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { normalizePhone } from "@/lib/phone";

async function desk() {
  const { membership } = await requireMember(["owner", "receptionist"]);
  return { clinicId: membership.clinic_id, supabase: await createClient() };
}

const checkbox = z.stringbool().default(false);

const patient = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(80),
  phone: z.string(),
  relation: z.enum(["self", "spouse", "child", "parent", "other"]),
  birthYear: z.union([
    z.literal(""),
    z.coerce.number().int().min(1900).max(new Date().getFullYear()),
  ]),
  isMinor: checkbox,
  guardian: checkbox,
  messages: checkbox,
  next: z.enum(["book", "profile"]),
});

export async function savePatient(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = patient.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter a name, and a birth year like 1990 or leave it empty.");
  const p = parsed.data;
  const phone = normalizePhone(p.phone);
  if (!phone) return failure("Enter a 10-digit mobile number, or an international one with +.");
  const { clinicId, supabase } = await desk();

  const { data: id, error } = await supabase.rpc("save_patient", {
    p_clinic: clinicId,
    p_phone: phone,
    p_name: p.name,
    p_relation: p.relation,
    p_birth_year: p.birthYear === "" ? undefined : p.birthYear,
    p_is_minor: p.isMinor,
    p_guardian: p.guardian,
    p_patient: p.id,
  });
  if (error) return fromDbError(error);
  if (p.messages) {
    const consent = await supabase.rpc("record_consent", {
      p_patient: id,
      p_purpose: "utility",
      p_granted: true,
    });
    if (consent.error) return fromDbError(consent.error);
  }
  revalidatePath("/", "layout");
  if (!p.id) redirect(p.next === "book" ? `/book?patient=${id}` : `/patients/${id}`);
  return success("Saved.");
}

const consent = z.object({
  patientId: z.uuid(),
  purpose: z.enum(["utility", "marketing"]),
  granted: z.stringbool(),
});

export async function recordConsent(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = consent.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const { supabase } = await desk();
  const { error } = await supabase.rpc("record_consent", {
    p_patient: parsed.data.patientId,
    p_purpose: parsed.data.purpose,
    p_granted: parsed.data.granted,
  });
  if (error) return fromDbError(error);
  revalidatePath("/", "layout");
  return success("Recorded.");
}

const merge = z.object({ keep: z.uuid(), drop: z.uuid() });

export async function mergePatients(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = merge.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Choose two records.");
  const { supabase } = await desk();
  const { error } = await supabase.rpc("merge_patients", {
    p_keep: parsed.data.keep,
    p_drop: parsed.data.drop,
  });
  if (error) return fromDbError(error);
  revalidatePath("/", "layout");
  redirect(`/patients/${parsed.data.keep}`);
}
