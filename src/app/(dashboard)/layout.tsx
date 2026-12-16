import type { ReactNode } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import { PatientSearch } from "@/components/patient-search";
import { Shell, type NavItem } from "@/components/shell";
import { signOut } from "@/features/auth/actions";
import { switchClinic } from "@/features/clinics/actions";
import { MessageAlerts } from "@/features/inbox/alerts";
import { listNotices } from "@/features/inbox/notices";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { viewer, membership } = await requireMember();
  const desk = membership.role !== "doctor";
  const owner = membership.role === "owner";
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  const items: NavItem[] = [
    { label: "Dashboard", href: "/" },
    {
      label: "Appointments",
      href: "/today",
      more: [
        ["Today", "/today"],
        ["Calendar", "/calendar"],
        ...(desk ? ([["Book", "/book"]] as [string, string][]) : []),
        ["Queue", "/queue"],
      ],
    },
    { label: "Patients", href: "/patients" },
    {
      label: "CRM",
      href: desk ? "/inbox" : "/follow-ups",
      more: [
        ...(desk ? ([["Inbox", "/inbox"]] as [string, string][]) : []),
        ["Follow-ups", "/follow-ups"],
        ...(owner ? ([["Broadcasts", "/broadcasts"]] as [string, string][]) : []),
      ],
    },
    ...(desk ? [{ label: "Billing", href: "/payments" }] : []),
    ...(owner
      ? [
          {
            label: "Clinical",
            href: "/settings/doctors",
            more: [
              ["Doctors", "/settings/doctors"],
              ["Services", "/settings/services"],
              ["Schedules", "/settings/schedules"],
            ] as [string, string][],
          },
          { label: "Reports", href: "/reports" },
          {
            label: "Settings",
            href: "/onboarding",
            more: [
              ["Setup", "/onboarding"],
              ["Branches", "/settings/branches"],
              ["Staff", "/settings/staff"],
              ["WhatsApp", "/settings/whatsapp"],
              ["Reminders", "/settings/notifications"],
              ["Payment setup", "/settings/payments"],
              ["Privacy", "/settings/privacy"],
              ["Audit log", "/settings/audit"],
              ["Two-step sign-in", "/mfa"],
            ] as [string, string][],
          },
        ]
      : []),
    ...(viewer.isPlatformAdmin ? [{ label: "Clinics", href: "/platform" }] : []),
  ];

  return (
    <Shell
      items={items}
      search={<PatientSearch />}
      account={data?.claims.email ?? "account"}
      signOut={signOut}
      clinic={{
        current: { id: membership.clinic_id, name: membership.clinics.name },
        all: viewer.memberships.map((m) => ({ id: m.clinic_id, name: m.clinics.name })),
        switchTo: switchClinic,
      }}
      notices={desk ? await listNotices(membership.clinic_id) : []}
    >
      <OfflineBanner />
      {membership.clinics.status === "suspended" && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          This clinic is suspended. You can view data, but changes are disabled.
        </p>
      )}
      {desk && <MessageAlerts clinicId={membership.clinic_id} />}
      <main className="screen mx-auto flex max-w-[1500px] flex-col gap-3 p-3 wide:gap-4 wide:p-5">{children}</main>
    </Shell>
  );
}
