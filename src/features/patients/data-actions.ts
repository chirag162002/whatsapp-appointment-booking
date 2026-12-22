"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, fromDbError, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const input = z.object({ patientId: z.uuid(), sure: z.literal("yes") });

export async function erasePatient(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Tick the box to confirm.");
  await requireMember(["owner"]);
  const db = await createClient();
  const patient = await db.from("patients").select("contact_id").eq("id", parsed.data.patientId).maybeSingle();
  if (!patient.data) return failure("Not found.");
  const { contact_id } = patient.data;

  const added = await db.rpc("add_data_request", { p_contact: contact_id, p_type: "deletion" });
  if (added.error) return fromDbError(added.error);
  const open = await db
    .from("data_requests")
    .select("id")
    .eq("contact_id", contact_id)
    .eq("type", "deletion")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (open.error) throw open.error;
  const erased = await db.rpc("erase_contact", { p_id: open.data.id });
  if (erased.error) {
    await db.rpc("close_data_request", { p_id: open.data.id, p_status: "refused" });
    return fromDbError(erased.error);
  }
  revalidatePath("/", "layout");
  redirect("/patients");
}
