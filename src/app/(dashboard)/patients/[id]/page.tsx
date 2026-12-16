import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { scheduleFollowUp } from "@/features/inbox/actions";
import { STATUS_LABELS } from "@/features/desk/queries";
import { recordConsent } from "@/features/patients/actions";
import { PatientForm } from "@/features/patients/patient-form";
import { RequestForm } from "@/features/privacy/request-form";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { addDays, formatDateTime, todayIst } from "@/lib/time";

const PURPOSES = [
  ["utility", "Appointment messages"],
  ["marketing", "Offers and news"],
] as const;

export default async function PatientPage({ params }: PageProps<"/patients/[id]">) {
  const { viewer, membership } = await requireMember();
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const supabase = await createClient();

  const found = await supabase
    .from("patients")
    .select("*, contacts(phone)")
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();
  if (found.error) throw found.error;
  const patient = found.data;
  if (!patient) notFound();
  if (patient.merged_into) redirect(`/patients/${patient.merged_into}`);

  // A doctor may only schedule under their own name.
  let doctorQuery = supabase
    .from("doctors")
    .select("id, display_name")
    .eq("clinic_id", membership.clinic_id)
    .eq("active", true)
    .order("display_name");
  if (membership.role === "doctor") doctorQuery = doctorQuery.eq("user_id", viewer.userId);

  const [family, visits, consents, doctors] = await Promise.all([
    supabase
      .from("patients")
      .select("id, name, relation")
      .eq("contact_id", patient.contact_id)
      .is("merged_into", null)
      .neq("id", id),
    supabase
      .from("appointments")
      .select("id, start_at, status, doctors(display_name)")
      .eq("patient_id", id)
      .order("start_at", { ascending: false })
      .limit(50),
    supabase
      .from("consents")
      .select("id, purpose, granted, source, at")
      .eq("contact_id", patient.contact_id)
      .order("id", { ascending: false }),
    doctorQuery,
  ]);
  if (doctors.error) throw doctors.error;
  if (family.error) throw family.error;
  if (visits.error) throw visits.error;
  if (consents.error) throw consents.error;
  const desk = membership.role !== "doctor";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{patient.name}</h1>
        <p className="text-sm text-muted-foreground">
          {patient.contacts.phone}
          {patient.birth_year && ` · born ${patient.birth_year}`}
          {patient.is_minor && " · under 18"}
        </p>
        {desk && (
          <p className="mt-2 flex gap-4 text-sm underline">
            <Link href={`/book?patient=${id}`}>Book</Link>
            <Link href={`/patients/merge?keep=${id}`}>Merge a duplicate</Link>
          </p>
        )}
      </div>

      {family.data.length > 0 && (
        <section className="surface p-4">
          <h2 className="mb-2 text-base font-bold">On the same number</h2>
          <ul className="text-sm">
            {family.data.map((f) => (
              <li key={f.id}>
                <Link href={`/patients/${f.id}`} className="underline">
                  {f.name}
                </Link>{" "}
                ({f.relation})
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="surface p-4">
        <h2 className="mb-2 text-base font-bold">Visits</h2>
        {visits.data.length === 0 && <p className="text-sm">No visits yet.</p>}
        <ul className="divide-y text-sm">
          {visits.data.map((v) => (
            <li key={v.id} className="py-2">
              <Link href={`/appointments/${v.id}`} className="underline">
                {formatDateTime(v.start_at)}
              </Link>{" "}
              · {v.doctors.display_name} · {STATUS_LABELS[v.status]}
            </li>
          ))}
        </ul>
      </section>

      <section className="surface p-4">
        <h2 className="mb-2 text-base font-bold">WhatsApp consent</h2>
        {PURPOSES.map(([purpose, label]) => {
          const granted = consents.data.find((c) => c.purpose === purpose)?.granted ?? false;
          return (
            <div key={purpose} className="flex flex-wrap items-center justify-between gap-2 py-1">
              <span className="text-sm">
                {label}: <strong>{granted ? "agreed" : "not agreed"}</strong>
              </span>
              {desk && (
                <ActionForm
                  key={`${purpose}${granted}`}
                  action={recordConsent}
                  submit={granted ? "Withdraw" : "Record agreement"}
                  variant="outline"
                  className="flex flex-col items-end gap-1"
                >
                  <input type="hidden" name="patientId" value={id} />
                  <input type="hidden" name="purpose" value={purpose} />
                  <input type="hidden" name="granted" value={String(!granted)} />
                </ActionForm>
              )}
            </div>
          );
        })}
        <ul className="mt-2 text-xs text-muted-foreground">
          {consents.data.map((c) => (
            <li key={c.id}>
              {formatDateTime(c.at)}: {c.purpose} {c.granted ? "agreed" : "withdrawn"} ({c.source})
            </li>
          ))}
        </ul>
      </section>

      {doctors.data.length > 0 && (
        <section className="surface p-4">
          <h2 className="mb-2 text-base font-bold">Follow-up reminder</h2>
          <ActionForm action={scheduleFollowUp} submit="Schedule reminder" reset>
            <input type="hidden" name="patientId" value={id} />
            <label className="flex flex-col gap-1 text-sm">
              Doctor
              <select name="doctorId" className="h-9 rounded-md border bg-field px-2">
                {doctors.data.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.display_name}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Remind on" name="due" type="date" min={addDays(todayIst(), 1)} required />
          </ActionForm>
        </section>
      )}

      {desk && (
        <details className="surface p-4">
          <summary className="cursor-pointer font-medium">Edit details</summary>
          <p className="my-2 text-sm text-muted-foreground">
            A new number applies to everyone on the old one, and message consent must be asked again.
          </p>
          <PatientForm
            key={`${patient.name}${patient.contacts.phone}`}
            next="profile"
            patient={{ ...patient, phone: patient.contacts.phone ?? "" }}
          />
        </details>
      )}

      {desk && <RequestForm contactId={patient.contact_id} />}
    </div>
  );
}
