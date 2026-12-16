import "server-only";
import { createAdminClient } from "@/lib/db/admin";
import { appUrl } from "@/lib/env";
import type { Database } from "@/lib/db/types";

type Role = Database["public"]["Enums"]["member_role"];
type DbError = { message: string; code?: string };
export type LinkResult = { error: DbError } | { link: string | null };

type Invite = { actorId: string; clinicId: string; email: string; name: string; role: Role };

// The token sits after "#", which browsers never send to a server or log.
const inviteUrl = (tokenHash: string, type: "invite" | "recovery") =>
  `${appUrl()}/invite#token_hash=${tokenHash}&type=${type}`;

/**
 * Adds a person to a clinic and, if they have never signed in, returns a
 * one-time set-password link. The database checks that the actor may do this.
 */
export async function inviteStaff(input: Invite): Promise<LinkResult> {
  const admin = createAdminClient();
  const email = input.email.toLowerCase();
  const add = (userId: string) =>
    admin.rpc("add_membership", {
      p_actor: input.actorId,
      p_clinic: input.clinicId,
      p_user: userId,
      p_role: input.role,
    });

  const existing = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing.error) return { error: existing.error };

  if (existing.data) {
    const added = await add(existing.data.id);
    if (added.error) return { error: added.error };
    const user = await admin.auth.admin.getUserById(existing.data.id);
    if (user.error) return { error: user.error };
    if (user.data.user.last_sign_in_at) return { link: null };
    return passwordLink(input.actorId, input.clinicId, existing.data.id);
  }

  const created = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data: { name: input.name } },
  });
  if (created.error) return { error: created.error };
  const added = await add(created.data.user.id);
  if (added.error) return { error: added.error };
  return { link: inviteUrl(created.data.properties.hashed_token, "invite") };
}

/** A new set-password link, or null if this account may not be reset by the actor. */
export async function passwordLink(
  actorId: string,
  clinicId: string,
  userId: string,
): Promise<LinkResult> {
  const admin = createAdminClient();
  const allowed = await admin.rpc("authorize_password_link", {
    p_actor: actorId,
    p_clinic: clinicId,
    p_user: userId,
  });
  if (allowed.error) return { error: allowed.error };
  if (!allowed.data) return { link: null };

  const user = await admin.auth.admin.getUserById(userId);
  if (user.error) return { error: user.error };
  const created = await admin.auth.admin.generateLink({
    type: "recovery",
    email: user.data.user.email!,
  });
  if (created.error) return { error: created.error };
  return { link: inviteUrl(created.data.properties.hashed_token, "recovery") };
}
