import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { requirePlatformAdmin } from "@/lib/auth";

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin();

  return (
    <>
      <AppHeader title="Platform" links={[{ href: "/platform", label: "Clinics" }]} />
      <main className="mx-auto max-w-3xl p-4">{children}</main>
    </>
  );
}
