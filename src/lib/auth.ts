import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";

export type Role = Database["public"]["Enums"]["member_role"];
/** Who is signed in, and what they belong to. Read once per request. */
export const getViewer = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("clinic_id, role, clinics(name, status)")
    .eq("user_id", data.claims.sub)
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;

  return {
    userId: data.claims.sub,
    email: String(data.claims.email ?? ""),
    membership: memberships[0],
  };
});

export async function requireViewer() {
  return (await getViewer()) ?? redirect("/login");
}

/** The signed-in person's clinic, limited to the given roles. */
export async function requireMember(roles?: Role[]) {
  const viewer = await requireViewer();
  const { membership } = viewer;
  if (!membership || (roles && !roles.includes(membership.role))) redirect("/no-access");
  return { viewer, membership };
}
