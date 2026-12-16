import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function OnboardingPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const clinic = membership.clinic_id;

  const [branches, services, doctors, links, hours] = await Promise.all([
    supabase.from("branches").select("id").eq("clinic_id", clinic).eq("active", true),
    supabase.from("services").select("id").eq("clinic_id", clinic).eq("active", true),
    supabase.from("doctors").select("id").eq("clinic_id", clinic).eq("active", true),
    supabase.from("doctor_branches").select("doctor_id").eq("clinic_id", clinic),
    supabase.from("schedules").select("doctor_id").eq("clinic_id", clinic),
  ]);
  for (const r of [branches, services, doctors, links, hours]) if (r.error) throw r.error;

  const whatsapp = await supabase
    .from("whatsapp_accounts")
    .select("clinic_id")
    .eq("clinic_id", clinic)
    .maybeSingle();
  if (whatsapp.error) throw whatsapp.error;

  const active = new Set(doctors.data!.map((d) => d.id));
  const linked = new Set(links.data!.map((l) => l.doctor_id));
  const steps = [
    { done: branches.data!.length > 0, label: "Add a branch", href: "/settings/branches" },
    { done: services.data!.length > 0, label: "Add a service and fee", href: "/settings/services" },
    {
      done: [...active].some((id) => linked.has(id)),
      label: "Add a doctor",
      href: "/settings/doctors",
    },
    {
      done: hours.data!.some((h) => active.has(h.doctor_id)),
      label: "Set weekly hours",
      href: "/settings/schedules",
    },
  ];
  const ready = steps.every((s) => s.done);

  return (
    <>
      <h1 className="mb-1 text-2xl font-bold tracking-tight">Clinic setup</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        {ready ? "Ready to take bookings." : "Finish these steps before booking."}
      </p>
      <ol className="divide-y">
        {steps.map((step) => (
          <li key={step.href} className="flex justify-between gap-2 py-3">
            <Link href={step.href} className="underline">
              {step.label}
            </Link>
            <span>{step.done ? "Done" : "To do"}</span>
          </li>
        ))}
        <li className="flex justify-between gap-2 py-3">
          <Link href="/settings/whatsapp" className="underline">
            Connect WhatsApp
          </Link>
          <span>{whatsapp.data ? "Done" : "Needed for chat booking"}</span>
        </li>
      </ol>
    </>
  );
}
