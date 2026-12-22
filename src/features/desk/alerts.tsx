// Patients a message did not reach, and a WhatsApp fault. Shown on every screen,
// because someone has to phone them.
import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/db/server";
import { markHandled } from "./actions";
import { alertText } from "./alert-text";

const CHANGES = ["cancelled", "delay", "rescheduled"] as const;

export async function MessageAlerts({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const [account, failed, unsent] = await Promise.all([
    supabase.from("whatsapp_accounts").select("status").eq("clinic_id", clinicId).maybeSingle(),
    supabase
      .from("messages")
      .select("id, kind, appointments(start_at, patients(name)), conversations(contacts(phone, patients(name)))")
      .eq("clinic_id", clinicId)
      .in("status", ["failed", "unknown"])
      .is("handled_at", null)
      .order("id")
      .limit(10),
    supabase
      .from("notices")
      .select("id, kind, problem, appointments(start_at, patients(name)), contacts(phone, patients(name))")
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
    ...failed.data.map((m) => ({
      key: "message",
      id: m.id,
      phone: m.conversations?.contacts?.phone,
      ...alertText({
        kind: m.kind,
        appointment: m.appointments,
        family: m.conversations?.contacts?.patients ?? [],
      }),
    })),
    ...unsent.data.map((n) => ({
      key: "notice",
      id: n.id,
      phone: n.contacts?.phone,
      ...alertText({
        kind: n.kind,
        problem: n.problem,
        appointment: n.appointments,
        family: n.contacts?.patients ?? [],
      }),
    })),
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
                <span>
                  <strong>{c.name}</strong> · {c.phone ?? "No phone number shared"}
                  <span className="block text-muted-foreground">{c.reason}</span>
                </span>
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
