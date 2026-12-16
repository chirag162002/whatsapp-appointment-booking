import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

export default async function AuditPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("audit_log")
    .select("id, actor_id, action, at")
    .eq("clinic_id", membership.clinic_id)
    .order("at", { ascending: false })
    .limit(100);
  if (error) throw error;

  // Names of people in this clinic; platform staff are not listed to owners.
  const { data: people, error: peopleError } = await supabase.from("profiles").select("id, email");
  if (peopleError) throw peopleError;
  const email = new Map(people.map((p) => [p.id, p.email]));

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">Audit log</h1>
      {rows.length === 0 && <p>Nothing recorded yet.</p>}
      <ul className="divide-y text-sm">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-2">
            <span>
              <strong>{row.action}</strong> by {email.get(row.actor_id ?? "") ?? "platform"}
            </span>
            <time dateTime={row.at}>{formatDateTime(row.at)}</time>
          </li>
        ))}
      </ul>
    </>
  );
}
