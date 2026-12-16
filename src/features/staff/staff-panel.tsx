import { ActionForm } from "@/components/action-form";
import { Field, RoleSelect } from "@/components/field";
import { createClient } from "@/lib/db/server";
import { inviteMember, newPasswordLink, saveMemberBranches, updateStaff } from "./actions";

/** Staff list and invite form, used by owners and by platform admins. */
export async function StaffPanel({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("memberships")
    .select("id, user_id, role, can_refund, can_export, active, branch_ids, profiles(name, email)")
    .eq("clinic_id", clinicId)
    .order("created_at");
  if (error) throw error;
  const branches = await supabase.from("branches").select("id, name").eq("clinic_id", clinicId);
  if (branches.error) throw branches.error;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-lg border p-4">
        <h2 className="mb-3 font-medium">Add a staff member</h2>
        <ActionForm action={inviteMember} submit="Add and get link" reset>
          <input type="hidden" name="clinicId" value={clinicId} />
          <Field label="Name" name="name" required minLength={2} />
          <Field label="Email" name="email" type="email" required />
          <RoleSelect />
        </ActionForm>
      </section>

      {members.length === 0 && <p>No staff yet. Add the clinic owner first.</p>}
      <ul className="flex flex-col gap-3">
        {members.map((member) => (
          <li key={member.id} className="rounded-lg border p-4">
            <p className="font-medium">{member.profiles.name || member.profiles.email}</p>
            <p className="text-sm text-muted-foreground">{member.profiles.email}</p>
            <ActionForm
              action={updateStaff}
              submit="Save"
              variant="outline"
              className="mt-3 flex flex-wrap items-center gap-3 text-sm"
            >
              <input type="hidden" name="membershipId" value={member.id} />
              {/* Remount after a save so the inputs show the stored values. */}
              <div
                key={`${member.role}${member.can_refund}${member.can_export}${member.active}`}
                className="flex flex-wrap items-center gap-3"
              >
                <RoleSelect defaultValue={member.role} />
                {(
                  [
                    ["canRefund", "Refunds", member.can_refund],
                    ["canExport", "CSV export", member.can_export],
                    ["active", "Active", member.active],
                  ] as const
                ).map(([name, label, checked]) => (
                  <label key={name} className="flex items-center gap-1">
                    <input type="checkbox" name={name} value="true" defaultChecked={checked} />
                    {label}
                  </label>
                ))}
              </div>
            </ActionForm>
            {member.role === "receptionist" && branches.data.length > 1 && (
              <ActionForm
                action={saveMemberBranches}
                submit="Save branches"
                variant="outline"
                className="mt-2 flex flex-wrap items-center gap-3 text-sm"
              >
                <input type="hidden" name="membershipId" value={member.id} />
                <span>Only these branches (none ticked means all):</span>
                {branches.data.map((branch) => (
                  <label key={branch.id} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      name="branch"
                      value={branch.id}
                      defaultChecked={member.branch_ids?.includes(branch.id)}
                    />
                    {branch.name}
                  </label>
                ))}
              </ActionForm>
            )}
            <ActionForm
              action={newPasswordLink}
              submit="New password link"
              variant="outline"
              className="mt-2 flex flex-col items-start gap-2"
            >
              <input type="hidden" name="clinicId" value={clinicId} />
              <input type="hidden" name="userId" value={member.user_id} />
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
