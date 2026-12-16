"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember, requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { inviteStaff, passwordLink } from "./service";

const role = z.enum(["owner", "receptionist", "doctor"]);
const invite = z.object({
  clinicId: z.uuid(),
  email: z.email(),
  name: z.string().trim().min(2).max(80),
  role,
});
const target = z.object({ clinicId: z.uuid(), userId: z.uuid() });
const update = z.object({
  membershipId: z.uuid(),
  role,
  canRefund: z.stringbool().default(false),
  canExport: z.stringbool().default(false),
  active: z.stringbool().default(false),
});

/** Owners manage their own clinic; platform admins manage any. */
async function actorFor(clinicId: string) {
  const viewer = await requireViewer();
  if (!viewer.isPlatformAdmin) {
    const { membership } = await requireMember(["owner"]);
    if (membership.clinic_id !== clinicId) return null;
  }
  return viewer.userId;
}

export async function inviteMember(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = invite.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter a name, a valid email and a role.");
  const actorId = await actorFor(parsed.data.clinicId);
  if (!actorId) return failure("You do not have permission to do that.");

  const result = await inviteStaff({ actorId, ...parsed.data });
  if ("error" in result) return fromDbError(result.error);
  revalidatePath("/", "layout");
  return result.link
    ? success("Added. Send them this one-time link. It expires in 1 hour.", result.link)
    : success("Added. They sign in with their existing password.");
}

export async function newPasswordLink(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = target.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const actorId = await actorFor(parsed.data.clinicId);
  if (!actorId) return failure("You do not have permission to do that.");

  const result = await passwordLink(actorId, parsed.data.clinicId, parsed.data.userId);
  if ("error" in result) return fromDbError(result.error);
  return result.link
    ? success("One-time link. It expires in 1 hour.", result.link)
    : failure("This account also belongs elsewhere, so it cannot be reset here.");
}

export async function updateStaff(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = update.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Invalid request.");
  const supabase = await createClient();
  // The database function checks the caller's permission.
  const { error } = await supabase.rpc("update_membership", {
    p_membership: parsed.data.membershipId,
    p_role: parsed.data.role,
    p_can_refund: parsed.data.canRefund,
    p_can_export: parsed.data.canExport,
    p_active: parsed.data.active,
  });
  if (error) return fromDbError(error);
  revalidatePath("/", "layout");
  return success("Saved.");
}

export async function saveMemberBranches(_: ActionState, form: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(form.get("membershipId"));
  const branches = z.array(z.uuid()).safeParse(form.getAll("branch"));
  if (!id.success || !branches.success) return failure("Invalid request.");
  const supabase = await createClient();
  // The database function checks the caller's permission.
  const { error } = await supabase.rpc("set_member_branches", {
    p_membership: id.data,
    p_branches: branches.data,
  });
  if (error) return fromDbError(error);
  revalidatePath("/", "layout");
  return success("Saved.");
}
