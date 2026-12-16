import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveBranch } from "@/features/setup/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";

type Branch = Database["public"]["Tables"]["branches"]["Row"];

function BranchForm({ branch }: { branch?: Branch }) {
  return (
    <ActionForm action={saveBranch} submit={branch ? "Save" : "Add branch"} reset={!branch}>
      {branch && <input type="hidden" name="id" value={branch.id} />}
      <Field label="Branch name" name="name" defaultValue={branch?.name} required />
      <Field label="Address" name="address" defaultValue={branch?.address} />
      <Field label="Phone" name="phone" type="tel" defaultValue={branch?.phone} />
      <Field label="Map link" name="mapUrl" type="url" defaultValue={branch?.map_url} />
      {branch && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" value="true" defaultChecked={branch.active} />
          Active
        </label>
      )}
    </ActionForm>
  );
}

export default async function BranchesPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const { data: branches, error } = await supabase
    .from("branches")
    .select("*")
    .eq("clinic_id", membership.clinic_id)
    .order("name");
  if (error) throw error;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Branches</h1>
      {branches.length === 0 && <p>No branches yet.</p>}
      {branches.map((branch) => (
        <details key={branch.id} className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">
            {branch.name} {!branch.active && "(inactive)"}
          </summary>
          <div className="mt-3">
            <BranchForm branch={branch} />
          </div>
        </details>
      ))}
      <section className="rounded-lg border p-4">
        <h2 className="mb-3 font-medium">Add a branch</h2>
        <BranchForm />
      </section>
    </div>
  );
}
