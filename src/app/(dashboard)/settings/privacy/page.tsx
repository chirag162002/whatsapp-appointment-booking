import { ActionForm } from "@/components/action-form";
import { closeDataRequest, eraseContact } from "@/features/privacy/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

const TYPES: Record<string, string> = {
  access: "See their data",
  correction: "Correct their data",
  deletion: "Delete their data",
  grievance: "Complaint",
};

const overdue = (r: { status: string; due_at: string }) => r.status === "open" && Date.parse(r.due_at) < Date.now();

export default async function PrivacyRequestsPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("data_requests")
    .select("id, type, status, due_at, created_at, contacts(phone, patients(id, name))")
    .eq("clinic_id", membership.clinic_id)
    .order("status", { ascending: false })
    .order("due_at")
    .limit(100);
  if (error) throw error;

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Privacy requests</h1>
      <p className="text-sm text-muted-foreground">Record a new one from the patient&apos;s page.</p>
      {data.length === 0 && <p className="surface p-4 text-sm">No requests.</p>}
      <ul className="divide-y text-sm">
        {data.map((r) => (
          <li key={r.id} className="flex flex-col items-start gap-2 py-3">
            <strong>{TYPES[r.type]}</strong>
            <span>
              {r.contacts.patients.map((p) => p.name).join(", ") || "No patient"} · {r.contacts.phone ?? "no phone"}
            </span>
            <span className={overdue(r) ? "text-destructive" : ""}>
              {r.status === "open" ? `Due ${formatDateTime(r.due_at)}` : r.status}
            </span>
            {(r.type === "access" || r.type === "correction") && (
              <a href={`/api/exports/data/${r.id}`} className="underline">
                Download their data
              </a>
            )}
            {r.status === "open" && r.type === "deletion" && (
              <details>
                <summary className="cursor-pointer">Erase</summary>
                <ActionForm action={eraseContact} submit="Erase now" variant="destructive">
                  <input type="hidden" name="id" value={r.id} />
                  <p>
                    Removes names, the phone number and chats. Appointments and payments stay without a name. This cannot
                    be undone.
                  </p>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="sure" required /> Erase this person&apos;s data
                  </label>
                </ActionForm>
              </details>
            )}
            {r.status === "open" && (
              <ActionForm action={closeDataRequest} submit="Close request" variant="outline">
                <input type="hidden" name="id" value={r.id} />
                <select name="status" aria-label="Outcome" className="h-9 rounded-md border bg-field px-2">
                  <option value="done">Done</option>
                  <option value="refused">Refused</option>
                </select>
              </ActionForm>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
