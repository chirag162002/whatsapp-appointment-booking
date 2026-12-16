import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { requirePlatformAdmin } from "@/lib/auth";

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin();

  return (
    <>
      <AppHeader title="Platform" links={[
          { href: "/platform", label: "Clinics" },
          { href: "/platform/billing", label: "Billing" },
          { href: "/platform/usage", label: "Usage" },
          { href: "/platform/health", label: "Health" },
          { href: "/mfa", label: "Two-step sign-in" },
        ]} />
      <main className="mx-auto max-w-3xl p-4">{children}</main>
    </>
  );
}
