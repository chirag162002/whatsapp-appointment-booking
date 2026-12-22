// Patients a message did not reach, and a WhatsApp fault. Shown on every screen,
// because someone has to phone them.
import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/db/server";
import { markHandled } from "./actions";

const CHANGES = ["cancelled", "delay", "rescheduled"] as const;

export async function MessageAlerts({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const [account, failed, unsent] = await Promise.all([
    supabase.from("whatsapp_accounts").select("status").eq("clinic_id", clinicId).maybeSingle(),
    supabase
      .from("messages")
      .select("id, conversations(contacts(phone))")
      .eq("clinic_id", clinicId)
      .in("status", ["failed", "unknown"])
      .is("handled_at", null)
      .order("id")
      .limit(10),
    supabase
      .from("notices")
      .select("id, contacts(phone)")
      .eq("clinic_id", clinicId)
      .in("kind", [...CHANGES])
      .not("problem", "is", null)
      .is("handled_at", null)
      .order("id")
      .limit(10),
  ]);
  if (failed.error) throw failed.error;
  if (unsent.error) throw unsent.error;
  const calls = [
    ...failed.data.map((m) => ({ key: "message", id: m.id, phone: m.conversations?.contacts?.phone })),
    ...unsent.data.map((n) => ({ key: "notice", id: n.id, phone: n.contacts?.phone })),
  ];

  return (
    <>
      {account.data?.status === "problem" && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          WhatsApp has a problem and messages are paused. Check Settings, then WhatsApp.
        </p>
      )}
      {calls.length > 0 && (
        <section aria-label="Please phone" className="bg-destructive/10 px-4 py-2 text-sm">
          <p className="font-medium text-destructive">A WhatsApp message did not arrive. Please phone:</p>
          <ul>
            {calls.map((c) => (
              <li key={`${c.key}${c.id}`} className="flex items-center gap-3 py-1">
                <span>{c.phone ?? "No phone number shared"}</span>
                <ActionForm action={markHandled} submit="Done" variant="outline">
                  <input type="hidden" name={c.key} value={c.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
