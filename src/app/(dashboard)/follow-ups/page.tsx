import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { cancelFollowUp } from "@/features/inbox/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const STATUS: Record<string, string> = {
  scheduled: "Scheduled",
  sent: "Reminded",
  cancelled: "Cancelled",
  skipped: "Not sent: no agreement or opted out",
};

export default async function FollowUpsPage() {
  const { membership } = await requireMember();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follow_ups")
    .select("id, due_on, status, patients(id, name, contacts(phone)), doctors(display_name)")
    .eq("clinic_id", membership.clinic_id)
    .order("due_on", { ascending: false })
    .limit(200);
  if (error) throw error;

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Follow-ups</h1>
      <p className="text-sm text-muted-foreground">Add one from a patient&apos;s page.</p>
      {data.length === 0 && <p className="surface p-4 text-sm">No follow-ups yet.</p>}
      <ul className="divide-y text-sm">
        {data.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <Link href={`/patients/${f.patients.id}`} className="underline">
                {f.patients.name}
              </Link>{" "}
              · {f.doctors.display_name} · {f.due_on} · {STATUS[f.status]}
              {f.status === "skipped" && f.patients.contacts.phone && ` (${f.patients.contacts.phone})`}
            </span>
            {f.status === "scheduled" && (
              <ActionForm action={cancelFollowUp} submit="Cancel" variant="outline">
                <input type="hidden" name="id" value={f.id} />
              </ActionForm>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
