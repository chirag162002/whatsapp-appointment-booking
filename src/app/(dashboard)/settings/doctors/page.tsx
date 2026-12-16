import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveDoctor } from "@/features/setup/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function DoctorsPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const clinic = membership.clinic_id;

  const [doctors, branches, services, logins] = await Promise.all([
    supabase
      .from("doctors")
      .select("*, doctor_branches(branch_id), doctor_services(service_id, fee_paise)")
      .eq("clinic_id", clinic)
      .order("display_name"),
    supabase.from("branches").select("id, name").eq("clinic_id", clinic).eq("active", true),
    supabase.from("services").select("id, name_en").eq("clinic_id", clinic).eq("active", true),
    supabase
      .from("memberships")
      .select("user_id, profiles(email)")
      .eq("clinic_id", clinic)
      .eq("role", "doctor")
      .eq("active", true),
  ]);
  if (doctors.error) throw doctors.error;
  if (branches.error) throw branches.error;
  if (services.error) throw services.error;
  if (logins.error) throw logins.error;

  if (!branches.data.length || !services.data.length) {
    return (
      <p>
        Add a <Link className="underline" href="/settings/branches">branch</Link> and a{" "}
        <Link className="underline" href="/settings/services">service</Link> first.
      </p>
    );
  }

  const form = (doctor?: (typeof doctors.data)[number]) => (
    <ActionForm action={saveDoctor} submit={doctor ? "Save" : "Add doctor"} reset={!doctor}>
      {doctor && <input type="hidden" name="id" value={doctor.id} />}
      <Field label="Doctor's name" name="displayName" defaultValue={doctor?.display_name} required />
      <Field label="Speciality" name="speciality" defaultValue={doctor?.speciality} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Login (a staff member with the doctor role)
        <select
          name="userId"
          defaultValue={doctor?.user_id ?? ""}
          className="h-9 rounded-md border bg-background px-2"
        >
          <option value="">No login</option>
          {logins.data.map((login) => (
            <option key={login.user_id} value={login.user_id}>
              {login.profiles.email}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="text-sm">
        <legend className="font-medium">Branches</legend>
        {branches.data.map((branch) => (
          <label key={branch.id} className="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              name="branch"
              value={branch.id}
              defaultChecked={
                doctor
                  ? doctor.doctor_branches.some((l) => l.branch_id === branch.id)
                  : branches.data.length === 1
              }
            />
            {branch.name}
          </label>
        ))}
      </fieldset>
      <fieldset className="text-sm">
        <legend className="font-medium">Services (leave the fee empty to use the usual one)</legend>
        {services.data.map((service) => {
          const link = doctor?.doctor_services.find((l) => l.service_id === service.id);
          return (
            <div key={service.id} className="flex flex-wrap items-center gap-2 py-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="service"
                  value={service.id}
                  defaultChecked={doctor ? Boolean(link) : services.data.length === 1}
                />
                {service.name_en}
              </label>
              <input
                name={`fee_${service.id}`}
                aria-label={`Fee for ${service.name_en}`}
                placeholder="Fee ₹"
                inputMode="decimal"
                defaultValue={link?.fee_paise != null ? link.fee_paise / 100 : ""}
                className="h-8 w-24 rounded-md border px-2"
              />
            </div>
          );
        })}
      </fieldset>
      {doctor && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" value="true" defaultChecked={doctor.active} />
          Active
        </label>
      )}
    </ActionForm>
  );

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Doctors</h1>
      {doctors.data.length === 0 && <p>No doctors yet.</p>}
      {doctors.data.map((doctor) => (
        <details key={doctor.id} className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">
            {doctor.display_name} {!doctor.active && "(inactive)"}
          </summary>
          <div className="mt-3">{form(doctor)}</div>
        </details>
      ))}
      <section className="rounded-lg border p-4">
        <h2 className="mb-3 font-medium">Add a doctor</h2>
        {form()}
      </section>
    </div>
  );
}
