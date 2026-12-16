import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { createClinic } from "@/features/clinics/actions";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

export default async function ClinicsPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data: clinics, error } = await supabase.rpc("platform_clinics");
  if (error) throw error;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight">Clinics</h1>
      <section className="surface p-4">
        <ActionForm action={createClinic} submit="Create clinic">
          <Field label="Clinic name" name="name" required minLength={2} />
        </ActionForm>
      </section>
      {clinics.length === 0 && <p>No clinics yet.</p>}
      <ul className="divide-y">
        {clinics.map((clinic) => (
          <li key={clinic.id} className="flex justify-between gap-2 py-3">
            <Link href={`/platform/clinics/${clinic.id}`} className="underline">
              {clinic.name}
            </Link>
            <span className="text-right text-sm text-muted-foreground">
              {clinic.status} · {clinic.plan ?? "no plan"}
              <br />
              {clinic.last_activity ? `Last active ${formatDateTime(clinic.last_activity)}` : "No activity yet"}
              {clinic.overdue > 0 && <span className="text-destructive"> · {clinic.overdue} overdue</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
