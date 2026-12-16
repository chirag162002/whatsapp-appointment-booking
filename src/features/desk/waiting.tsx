import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";
import { handBack } from "./actions";

const dayAgo = () => new Date(Date.now() - 86_400_000).toISOString();

/** Chats where the patient asked for a person. The bot stays quiet until handed back. */
export async function WaitingForStaff({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select("id, updated_at, contacts(phone)")
    .eq("clinic_id", clinicId)
    .eq("mode", "human")
    .gte("updated_at", dayAgo())
    .order("updated_at");
  if (error) throw error;
  if (!data.length) return null;

  return (
    <section aria-label="Waiting for staff" className="rounded-lg border border-destructive/40 p-3">
      <h2 className="font-medium">Patients asking for staff ({data.length})</h2>
      <p className="text-sm text-muted-foreground">Phone them, then hand the chat back to the bot.</p>
      <ul className="divide-y text-sm">
        {data.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              {c.contacts.phone ?? "No phone number shared"} · {formatDateTime(c.updated_at)}
            </span>
            <ActionForm action={handBack} submit="Hand back" variant="outline">
              <input type="hidden" name="id" value={c.id} />
            </ActionForm>
          </li>
        ))}
      </ul>
    </section>
  );
}
