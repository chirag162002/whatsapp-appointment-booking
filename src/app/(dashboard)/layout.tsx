import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { OfflineBanner } from "@/components/offline-banner";
import { PatientSearch } from "@/components/patient-search";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { switchClinic } from "@/features/clinics/actions";
import { MessageAlerts } from "@/features/inbox/alerts";
import { requireMember } from "@/lib/auth";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { viewer, membership } = await requireMember();
  const desk = membership.role !== "doctor";
  const owner = membership.role === "owner";
  const to = (href: string, label: string) => ({ href, label });
  const groups = [
    {
      links: [
        to("/", "Today"),
        ...(desk ? [to("/book", "Book")] : []),
        to("/queue", "Queue"),
        to("/calendar", "Calendar"),
        to("/patients", "Patients"),
        ...(desk ? [to("/inbox", "Inbox"), to("/payments", "Payments")] : []),
        to("/follow-ups", "Follow-ups"),
        ...(owner ? [to("/broadcasts", "Broadcasts"), to("/reports", "Reports")] : []),
      ],
    },
    ...(owner
      ? [
          {
            label: "Clinic setup",
            links: [
              to("/onboarding", "Setup"),
              to("/settings/branches", "Branches"),
              to("/settings/services", "Services"),
              to("/settings/doctors", "Doctors"),
              to("/settings/schedules", "Schedules"),
              to("/settings/staff", "Staff"),
              to("/settings/whatsapp", "WhatsApp"),
              to("/settings/notifications", "Reminders"),
              to("/settings/payments", "Payment setup"),
              to("/settings/privacy", "Privacy"),
              to("/settings/audit", "Audit log"),
              to("/mfa", "Two-step sign-in"),
            ],
          },
        ]
      : []),
    ...(viewer.isPlatformAdmin ? [{ label: "Platform", links: [to("/platform", "Platform")] }] : []),
  ];

  return (
    <AppShell
      clinic={membership.clinics.name}
      groups={groups}
      signOut={signOut}
      tools={
        <>
          <PatientSearch />
          <span className="ml-auto" />
          <ThemeToggle />
        </>
      }
    >
      <OfflineBanner />
      {membership.clinics.status === "suspended" && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          This clinic is suspended. You can view data, but changes are disabled.
        </p>
      )}
      {desk && <MessageAlerts clinicId={membership.clinic_id} />}
      {viewer.memberships.length > 1 && (
        <form action={switchClinic} className="flex gap-2 px-4 pt-3">
          <select
            key={membership.clinic_id}
            name="clinicId"
            aria-label="Clinic"
            defaultValue={membership.clinic_id}
            className="h-9 rounded-md border bg-background px-2 text-sm"
          >
            {viewer.memberships.map((m) => (
              <option key={m.clinic_id} value={m.clinic_id}>
                {m.clinics.name}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            Switch clinic
          </Button>
        </form>
      )}
      <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4 lg:p-5">{children}</main>
    </AppShell>
  );
}
