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
    isPlatformAdmin: admins.data.length > 0,
    memberships: memberships.data,
  };
});

export async function requireViewer() {
  return (await getViewer()) ?? redirect("/login");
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
