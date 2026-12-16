"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { CLINIC_COOKIE, requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const newClinic = z.object({ name: z.string().trim().min(2).max(120) });
const status = z.object({ clinicId: z.uuid(), status: z.enum(["active", "suspended"]) });

const slugify = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "clinic";

export async function createClinic(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = newClinic.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter the clinic name.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_clinic", {
    p_name: parsed.data.name,
    p_slug: slugify(parsed.data.name),
  });
  if (error) return fromDbError(error);
  redirect(`/platform/clinics/${data}`);
}

export async function setClinicStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = status.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_clinic_status", {
    p_clinic: parsed.data.clinicId,
    p_status: parsed.data.status,
  });
  if (error) return fromDbError(error);
  revalidatePath("/platform", "layout");
  return success("Saved.");
}

/** Only changes which clinic is shown; access is still checked on every page. */
export async function switchClinic(form: FormData) {
  const id = z.uuid().parse(form.get("clinicId"));
  (await cookies()).set(CLINIC_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
  redirect("/");
}
