import Link from "next/link";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bookAppointment, rescheduleAppointment } from "@/features/desk/actions";
import { selectClass } from "@/features/desk/filters";
import { listResources } from "@/features/desk/queries";
import { PatientForm } from "@/features/patients/patient-form";
import { searchPatients } from "@/features/patients/search";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime, formatTime, todayIst } from "@/lib/time";

const uuid = (value: unknown) => z.uuid().safeParse(value).data;

export default async function BookPage({ searchParams }: PageProps<"/book">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const params = await searchParams;
  const clinicId = membership.clinic_id;
  const supabase = await createClient();

  // Rescheduling keeps the patient and service and only picks a new place.
  const movingId = uuid(params.reschedule);
  const moving = movingId
    ? await supabase
        .from("appointments")
        .select("id, patient_id, service_id, doctor_id, branch_id, start_at, status")
        .eq("id", movingId)
        .eq("clinic_id", clinicId)
        .maybeSingle()
    : null;
  if (moving?.error) throw moving.error;
  const old = moving?.data?.status === "booked" ? moving.data : null;
  if (movingId && !old) return <p>That appointment can no longer be rescheduled.</p>;

  const patientId = old?.patient_id ?? uuid(params.patient);
  const found = patientId
    ? await supabase
        .from("patients")
        .select("id, name, contacts(phone)")
        .eq("id", patientId)
        .eq("clinic_id", clinicId)
        .is("merged_into", null)
        .maybeSingle()
    : null;
  if (found?.error) throw found.error;
  const patient = found?.data;

  if (!patient) {
    const q = String(params.q ?? "");
    const matches = q ? await searchPatients(clinicId, q, 10) : [];
    // "Walk-in" has to survive finding or adding the patient.
    const walking = params.walkin === "true";
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <h1 className="text-2xl font-bold tracking-tight">New booking</h1>
        <form className="flex gap-2">
          {walking && <input type="hidden" name="walkin" value="true" />}
          <Input name="q" aria-label="Find patient" placeholder="Name or phone" defaultValue={q} />
          <Button type="submit" variant="outline">
            Find
          </Button>
        </form>
        {q && matches.length === 0 && <p className="text-sm">No match. Add them below.</p>}
        <ul aria-label="Matches" className="divide-y text-sm">
          {matches.map((m) => (
            <li key={m.id} className="py-2">
              <Link href={`/book?patient=${m.id}${walking ? "&walkin=true" : ""}`} className="underline">
                {m.name}
              </Link>{" "}
              <span className="text-muted-foreground">{m.contacts.phone}</span>
            </li>
          ))}
        </ul>
        <section className="surface p-4">
          <h2 className="mb-3 text-base font-bold">New patient</h2>
          <PatientForm next="book" walkIn={walking} />
        </section>
      </div>
    );
  }

  const { doctors, branches } = await listResources(clinicId);
  const doctor = doctors.find((d) => d.id === (params.doctor ?? old?.doctor_id)) ?? doctors[0];
  const theirs = branches.filter((b) => doctor?.doctor_branches.some((l) => l.branch_id === b.id));
  const branch = theirs.find((b) => b.id === (params.branch ?? old?.branch_id)) ?? theirs[0];
  if (!doctor || !branch) return <p>Finish clinic setup before booking.</p>;
  const services = doctor.doctor_services.map((l) => l.services).filter((s) => s.active);
  const service = old
    ? services.find((s) => s.id === old.service_id)
    : (services.find((s) => s.id === params.service) ?? services[0]);
  const walkIn = !old && params.walkin === "true";
  const date = walkIn ? todayIst() : (z.iso.date().safeParse(params.date).data ?? todayIst());

  const [slots, upcoming] = await Promise.all([
    supabase.rpc("available_slots", { p_doctor: doctor.id, p_branch: branch.id, p_date: date }),
    supabase
      .from("appointments")
      .select("id, start_at, doctors(display_name)")
      .eq("patient_id", patient.id)
      .eq("status", "booked")
      .gte("start_at", new Date().toISOString())
      .order("start_at")
      .limit(5),
  ]);
  if (slots.error) throw slots.error;
  if (upcoming.error) throw upcoming.error;
  const open = slots.data.filter((s) => new Date(s.end_at) > new Date() && s.free > 0);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">{old ? "Reschedule" : "New booking"}</h1>
      <p className="text-sm">
        {patient.name} · {patient.contacts.phone}{" "}
        {!old && (
          <Link href={walkIn ? "/book?walkin=true" : "/book"} className="underline">
            Change patient
          </Link>
        )}
      </p>
      {old && <p className="text-sm">Now booked for {formatDateTime(old.start_at)}.</p>}
      {!old && upcoming.data.length > 0 && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          Already booked:{" "}
          {upcoming.data
            .map((a) => `${formatDateTime(a.start_at)} (${a.doctors.display_name})`)
            .join("; ")}
        </p>
      )}

      <form
        key={`${doctor.id}${branch.id}${service?.id}${date}${walkIn}`}
        className="flex flex-wrap items-center gap-2"
      >
        {old ? (
          <input type="hidden" name="reschedule" value={old.id} />
        ) : (
          <input type="hidden" name="patient" value={patient.id} />
        )}
        <select name="doctor" aria-label="Doctor" defaultValue={doctor.id} className={selectClass}>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.display_name}
            </option>
          ))}
        </select>
        <select name="branch" aria-label="Branch" defaultValue={branch.id} className={selectClass}>
          {theirs.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        {!old && (
          <select name="service" aria-label="Service" defaultValue={service?.id} className={selectClass}>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_en}
              </option>
            ))}
          </select>
        )}
        <input
          type="date"
          name="date"
          aria-label="Date"
          defaultValue={date}
          min={todayIst()}
          className={selectClass}
        />
        {!old && (
          <label className="flex items-center gap-1 text-sm">
            <input type="checkbox" name="walkin" value="true" defaultChecked={walkIn} /> Walk-in
            (here now)
          </label>
        )}
        <Button type="submit" variant="outline">
          Show times
        </Button>
      </form>

      {!service ? (
        <p className="text-sm">This doctor does not offer that service. Choose another doctor.</p>
      ) : open.length === 0 ? (
        <p className="text-sm">No free times on this date.</p>
      ) : (
        <ActionForm
          key={`${doctor.id}${branch.id}${date}${walkIn}`}
          action={old ? rescheduleAppointment : bookAppointment}
          submit={old ? "Move appointment" : "Book"}
        >
          {old && <input type="hidden" name="id" value={old.id} />}
          <input type="hidden" name="doctorId" value={doctor.id} />
          <input type="hidden" name="branchId" value={branch.id} />
          <input type="hidden" name="serviceId" value={service.id} />
          <input type="hidden" name="patientId" value={patient.id} />
          <input type="hidden" name="source" value={walkIn ? "walk_in" : "phone"} />
          <fieldset className="flex flex-wrap gap-2 text-sm">
            <legend className="mb-2 font-medium">Free times</legend>
            {open.map((s, i) => (
              <label
                key={s.start_at}
                className="flex items-center gap-2 rounded-md border px-3 py-2 has-checked:bg-muted"
              >
                <input
                  type="radio"
                  name="start"
                  value={s.start_at}
                  // A walk-in takes the next free time unless told otherwise.
                  defaultChecked={walkIn && i === 0}
                  required
                />
                {s.mode === "slot"
                  ? formatTime(s.start_at)
                  : `Queue ${formatTime(s.start_at)}–${formatTime(s.end_at)}, ${s.free} left`}
              </label>
            ))}
          </fieldset>
        </ActionForm>
      )}
    </div>
  );
}
