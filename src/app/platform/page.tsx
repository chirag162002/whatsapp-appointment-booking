import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { createClinic } from "@/features/clinics/actions";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function ClinicsPage() {
  await requirePlatformAdmin();
  const supabase = await createClient();
  const { data: clinics, error } = await supabase
    .from("clinics")
    .select("id, name, status")
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Clinics</h1>
      <section className="rounded-lg border p-4">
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
            <span className="text-sm text-muted-foreground">{clinic.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
