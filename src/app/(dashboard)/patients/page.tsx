import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PatientForm } from "@/features/patients/patient-form";
import { searchPatients } from "@/features/patients/search";
import { requireMember } from "@/lib/auth";

export default async function PatientsPage({ searchParams }: PageProps<"/patients">) {
  const { membership } = await requireMember();
  const q = String((await searchParams).q ?? "");
  const patients = await searchPatients(membership.clinic_id, q, 50);
  const desk = membership.role !== "doctor";
  const canExport = membership.role === "owner" || (desk && membership.can_export);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Patients</h1>
      <form className="flex gap-2">
        <Input name="q" aria-label="Search patients" placeholder="Name or phone" defaultValue={q} />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {canExport && (
        <a href="/api/exports/patients" className="text-sm underline">
          Download all as CSV
        </a>
      )}
      {patients.length === 0 && <p className="text-sm">No results.</p>}
      <ul aria-label="Patients" className="divide-y text-sm">
        {patients.map((p) => (
          <li key={p.id} className="py-2">
            <Link href={`/patients/${p.id}`} className="underline">
              {p.name}
            </Link>{" "}
            <span className="text-muted-foreground">{p.contacts.phone}</span>
          </li>
        ))}
      </ul>
      {patients.length === 50 && <p className="text-sm">Showing 50. Search to narrow down.</p>}
      {desk && (
        <details className="surface p-4">
          <summary className="cursor-pointer font-medium">Add a patient</summary>
          <div className="mt-3">
            <PatientForm next="profile" />
          </div>
        </details>
      )}
    </div>
  );
}
