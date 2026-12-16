import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { signOut } from "@/features/auth/actions";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const ITEMS = [
  { label: "Clinics", href: "/platform" },
  { label: "Billing", href: "/platform/billing" },
  { label: "Usage", href: "/platform/usage" },
  { label: "Health", href: "/platform/health" },
  { label: "Two-step sign-in", href: "/mfa" },
];

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  return (
    <Shell items={ITEMS} account={data?.claims.email ?? "account"} signOut={signOut}>
      <main className="screen mx-auto flex max-w-4xl flex-col gap-4 p-3 wide:p-5">{children}</main>
    </Shell>
  );
}
