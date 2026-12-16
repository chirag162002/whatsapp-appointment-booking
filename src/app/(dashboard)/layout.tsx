import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { Button } from "@/components/ui/button";
import { switchClinic } from "@/features/clinics/actions";
import { MessageAlerts } from "@/features/inbox/alerts";
import { requireMember } from "@/lib/auth";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { viewer, membership } = await requireMember();
  const links = [
    { href: "/", label: "Today" },
    { href: "/queue", label: "Queue" },
    { href: "/calendar", label: "Calendar" },
    { href: "/patients", label: "Patients" },
  ];
  const desk = membership.role !== "doctor";
  if (desk) {
    links.splice(1, 0, { href: "/book", label: "Book" });
    links.push({ href: "/inbox", label: "Inbox" });
    links.push({ href: "/payments", label: "Payments" });
  }
  links.push({ href: "/follow-ups", label: "Follow-ups" });
  if (membership.role === "owner") {
    links.push({ href: "/onboarding", label: "Setup" });
    links.push({ href: "/settings/branches", label: "Branches" });
    links.push({ href: "/settings/services", label: "Services" });
    links.push({ href: "/settings/doctors", label: "Doctors" });
    links.push({ href: "/settings/schedules", label: "Schedules" });
    links.push({ href: "/settings/staff", label: "Staff" });
    links.push({ href: "/settings/whatsapp", label: "WhatsApp" });
    links.push({ href: "/settings/notifications", label: "Reminders" });
    links.push({ href: "/broadcasts", label: "Broadcasts" });
    links.push({ href: "/reports", label: "Reports" });
    links.push({ href: "/settings/payments", label: "Payment setup" });
    links.push({ href: "/settings/privacy", label: "Privacy" });
    links.push({ href: "/settings/audit", label: "Audit log" });
    links.push({ href: "/mfa", label: "Two-step sign-in" });
  }
  if (viewer.isPlatformAdmin) links.push({ href: "/platform", label: "Platform" });

  return (
    <>
      <AppHeader title={membership.clinics.name} links={links} />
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
      <main className="mx-auto max-w-6xl p-4">{children}</main>
    </>
  );
}
