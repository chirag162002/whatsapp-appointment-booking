import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";

export type Role = Database["public"]["Enums"]["member_role"];
export const CLINIC_COOKIE = "clinic";

/** Who is signed in, and what they belong to. Read once per request. */
export const getViewer = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const userId = data.claims.sub;
  const secondStep = data.claims.aal === "aal2";
  // The database refuses such a session, so do not ask it anything.
  if (!secondStep && (await hasSecondStep(supabase))) return null;

  const [admins, memberships] = await Promise.all([
    supabase.from("platform_admins").select("user_id"),
    supabase
      .from("memberships")
      .select("clinic_id, role, can_refund, can_export, clinics(name, status)")
      .eq("user_id", userId)
      .eq("active", true)
      .order("created_at"),
  ]);
  if (admins.error) throw admins.error;
  if (memberships.error) throw memberships.error;

  return {
    userId,
    email: String(data.claims.email ?? ""),
    // Platform powers need two-step sign-in, whether or not it is set up yet.
    isPlatformAdmin: admins.data.length > 0 && secondStep,
    mustSetUpSecondStep: admins.data.length > 0 && !secondStep,
    memberships: memberships.data,
  };
});

async function hasSecondStep(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2";
}

export async function requireViewer() {
  const viewer = await getViewer();
  if (viewer) return viewer.mustSetUpSecondStep ? redirect("/mfa") : viewer;
  const { data } = await (await createClient()).auth.getClaims();
  return redirect(data?.claims ? "/mfa" : "/login");
}

/** The clinic being worked on, limited to the given roles. */
export async function requireMember(roles?: Role[]) {
  const viewer = await requireViewer();
  const chosen = (await cookies()).get(CLINIC_COOKIE)?.value;
  const membership =
    viewer.memberships.find((m) => m.clinic_id === chosen) ?? viewer.memberships[0];

  if (!membership) redirect(viewer.isPlatformAdmin ? "/platform" : "/no-access");
  if (roles && !roles.includes(membership.role)) redirect("/no-access");
  return { viewer, membership };
}

export async function requirePlatformAdmin() {
  const viewer = await requireViewer();
  if (!viewer.isPlatformAdmin) redirect("/no-access");
  return viewer;
}
