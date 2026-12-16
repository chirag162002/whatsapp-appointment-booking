import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { markHandled, retryMessage } from "@/features/inbox/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

const REASONS: Record<string, string> = {
  opted_out: "They opted out of messages",
  no_consent: "No agreement to WhatsApp messages is recorded",
  not_connected: "WhatsApp is not connected",
  "131026": "This number cannot receive the message",
  "131047": "More than 24 hours since they wrote",
  "131049": "WhatsApp's marketing limit for this person",
  "131050": "They stopped marketing messages",
  "132000": "The template did not match",
  "132001": "The template is not approved",
  "131042": "WhatsApp payment problem",
};

const TOLD: Record<string, string> = {
  cancelled: "was not told their appointment is cancelled",
  delay: "was not told the doctor is late",
  rescheduled: "was not told their appointment moved",
};

export default async function FailedPage() {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const clinic = membership.clinic_id;
  const supabase = await createClient();
  const [messages, notices] = await Promise.all([
    supabase
      .from("messages")
      .select("id, body, status, error_code, created_at, conversation_id, conversations(contacts(phone))")
      .eq("clinic_id", clinic)
      .in("status", ["failed", "unknown"])
      .is("handled_at", null)
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("notices")
      .select("id, kind, problem, contacts(phone), appointments(id, start_at, patients(name))")
      .eq("clinic_id", clinic)
      .in("kind", Object.keys(TOLD))
      .not("problem", "is", null)
      .is("handled_at", null)
      .order("id", { ascending: false })
      .limit(100),
  ]);
  if (messages.error) throw messages.error;
  if (notices.error) throw notices.error;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight">Messages that did not arrive</h1>
      <LiveRefresh clinicId={clinic} />

      <section aria-label="Phone these patients" className="surface p-4">
        <h2 className="text-base font-bold">Phone these patients</h2>
        {notices.data.length === 0 && <p className="text-sm">No one.</p>}
        <ul className="divide-y text-sm">
          {notices.data.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <Link href={`/appointments/${n.appointments!.id}`} className="underline">
                  {n.appointments!.patients.name}
                </Link>{" "}
                ({n.contacts.phone ?? "no phone"}) {TOLD[n.kind]}: {formatDateTime(n.appointments!.start_at)}.{" "}
                {REASONS[n.problem!]}.
              </span>
              <ActionForm action={markHandled} submit="Called" variant="outline">
                <input type="hidden" name="notice" value={n.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Failed sends" className="surface p-4">
        <h2 className="text-base font-bold">Failed sends</h2>
        {messages.data.length === 0 && <p className="text-sm">None.</p>}
        <ul className="divide-y text-sm">
          {messages.data.map((m) => (
            <li key={m.id} className="flex flex-col gap-1 py-2">
              <Link href={`/inbox/${m.conversation_id}`} className="underline">
                {m.conversations.contacts.phone ?? "No phone number"} · {formatDateTime(m.created_at)}
              </Link>
              <span className="truncate">{m.body}</span>
              <span className="text-destructive">
                {m.status === "unknown"
                  ? "Outcome unknown: it may have arrived. Check before trying again."
                  : (REASONS[m.error_code ?? ""] ?? `WhatsApp error ${m.error_code ?? ""}`)}
              </span>
              <span className="flex gap-2">
                <ActionForm action={retryMessage} submit="Try again" variant="outline">
                  <input type="hidden" name="id" value={m.id} />
                </ActionForm>
                <ActionForm action={markHandled} submit="Mark handled" variant="outline">
                  <input type="hidden" name="message" value={m.id} />
                </ActionForm>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
