import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveService } from "@/features/setup/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";
import { formatRupees } from "@/lib/money";

type Service = Database["public"]["Tables"]["services"]["Row"];

function ServiceForm({ service }: { service?: Service }) {
  return (
    <ActionForm action={saveService} submit={service ? "Save" : "Add service"} reset={!service}>
      {service && <input type="hidden" name="id" value={service.id} />}
      <Field label="Service name" name="nameEn" defaultValue={service?.name_en} required />
      <Field label="Name in Hindi (optional)" name="nameHi" defaultValue={service?.name_hi} />
      <Field
        label="Fee in rupees"
        name="fee"
        inputMode="decimal"
        defaultValue={service ? String(service.fee_paise / 100) : ""}
        required
      />
      {service && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" value="true" defaultChecked={service.active} />
          Active
        </label>
      )}
    </ActionForm>
  );
}

export default async function ServicesPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const { data: services, error } = await supabase
    .from("services")
    .select("*")
    .eq("clinic_id", membership.clinic_id)
    .order("name_en");
  if (error) throw error;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Services and fees</h1>
      {services.length === 0 && <p>No services yet.</p>}
      {services.map((service) => (
        <details key={service.id} className="surface p-4">
          <summary className="cursor-pointer font-medium">
            {service.name_en}, {formatRupees(service.fee_paise)} {!service.active && "(inactive)"}
          </summary>
          <div className="mt-3">
            <ServiceForm service={service} />
          </div>
        </details>
      ))}
      <section className="surface p-4">
        <h2 className="mb-3 text-base font-bold">Add a service</h2>
        <ServiceForm />
      </section>
    </div>
  );
}
