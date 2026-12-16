import { ActionForm } from "@/components/action-form";
import { sendBroadcast } from "@/features/inbox/actions";
import { MARKETING_PAISE } from "@/features/whatsapp/templates";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

export default async function BroadcastsPage() {
  const { membership } = await requireMember(["owner"]);
  const clinic = membership.clinic_id;
  const supabase = await createClient();
  const [audience, sent] = await Promise.all([
    membership.clinics.status === "active" ? supabase.rpc("broadcast_audience", { p_clinic: clinic }) : null,
    supabase
      .from("broadcasts")
      .select("*")
      .eq("clinic_id", clinic)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (audience?.error) throw audience.error;
  if (sent.error) throw sent.error;
  const count = async (broadcast: string, statuses: ("delivered" | "read" | "failed" | "unknown")[]) => {
    const result = await supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("broadcast_id", broadcast)
      .in("status", statuses);
    if (result.error) throw result.error;
    return result.count ?? 0;
  };
  const rows = await Promise.all(
    sent.data.map(async (b) => ({
      ...b,
      delivered: await count(b.id, ["delivered", "read"]),
      failed: await count(b.id, ["failed", "unknown"]),
    })),
  );
  const people = audience?.data ?? 0;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Broadcasts</h1>
      <p className="text-sm">
        <strong>{people}</strong> {people === 1 ? "person has" : "people have"} agreed to offers and news.
        Estimated Meta charge: <strong>{formatRupees(people * MARKETING_PAISE)}</strong>.
      </p>
      <p className="text-sm text-muted-foreground">
        The estimate uses published third-party rates with GST. Meta bills what it delivers.
      </p>
      {people > 0 ? (
        <ActionForm action={sendBroadcast} submit="Send to everyone who agreed" reset className="surface flex flex-col gap-3 p-4">
          <textarea
            name="body"
            aria-label="Message"
            required
            maxLength={500}
            rows={4}
            className="rounded-md border bg-field px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="sure" required /> I have checked the text, the count and the cost
          </label>
        </ActionForm>
      ) : (
        <p className="text-sm">
          Record a patient&apos;s agreement to offers and news on their page before sending.
        </p>
      )}
      {rows.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-bold">Sent</h2>
          <ul className="divide-y text-sm">
            {rows.map((b) => (
              <li key={b.id} className="py-2">
                <p className="break-words">{b.body}</p>
                <p className="text-muted-foreground">
                  {formatDateTime(b.created_at)} · {b.recipients} chosen · {b.delivered} delivered · {b.failed} failed
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
