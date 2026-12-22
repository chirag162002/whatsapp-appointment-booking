import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import { PatientSearch } from "@/components/patient-search";
import { Shell, type NavItem } from "@/components/shell";
import { signOut } from "@/features/auth/actions";
import { MessageAlerts } from "@/features/desk/alerts";
import { requireMember } from "@/lib/auth";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { viewer, membership } = await requireMember();
  const desk = membership.role !== "doctor";

  const items: NavItem[] = [
    { label: "Today", href: "/" },
    ...(desk ? [{ label: "Add booking", href: "/book" }] : []),
    { label: "Patients", href: "/patients" },
    ...(membership.role === "owner"
      ? [
          {
            label: "Settings",
            href: "/settings/branches",
            more: [
              ["Clinic", "/settings/branches"],
              ["Doctors", "/settings/doctors"],
              ["Services and fees", "/settings/services"],
              ["Timings and holidays", "/settings/schedules"],
              ["WhatsApp", "/settings/whatsapp"],
            ] as [string, string][],
          },
        ]
      : []),
  ];

  return (
    <Shell items={items} search={<PatientSearch />} account={viewer.email} signOut={signOut} clinicName={membership.clinics.name}>
      <OfflineBanner />
      {desk && <MessageAlerts clinicId={membership.clinic_id} />}
      <main className="screen mx-auto flex max-w-[1240px] flex-col gap-3 p-3 wide:gap-4 wide:p-5">{children}</main>
    </Shell>
  );
}
