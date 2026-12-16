import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { handBack } from "@/features/desk/actions";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { sendDetails, sendReply, takeOver } from "@/features/inbox/actions";
import { MarkRead } from "@/features/inbox/mark-read";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

const DELIVERY: Record<string, string> = {
  queued: "waiting",
  sending: "sending",
  sent: "sent",
  delivered: "delivered",
  read: "read",
  failed: "failed",
  unknown: "may not have arrived",
  cancelled: "not sent",
};

// Read once per request: the window either is open now or is not.
const windowEnd = (lastInbound: string | null) => {
  const ends = lastInbound ? Date.parse(lastInbound) + 86_400_000 : 0;
  return ends > Date.now() ? ends : null;
};
const nowIso = () => new Date().toISOString();

export default async function ChatPage({ params }: PageProps<"/inbox/[id]">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const supabase = await createClient();
  const found = await supabase
    .from("conversations")
    .select("*, contacts(phone, opted_out_at, patients(id, name))")
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();
  if (found.error) throw found.error;
  const chat = found.data;
  if (!chat) notFound();

  const [messages, upcoming] = await Promise.all([
    supabase
      .from("messages")
      .select("id, direction, body, status, created_at, kind")
      .eq("conversation_id", id)
      .order("id", { ascending: false })
      .limit(200),
    supabase
      .from("appointments")
      .select("id, start_at, patients!inner(name, contact_id)")
      .eq("patients.contact_id", chat.contact_id)
      .eq("status", "booked")
      .gte("start_at", nowIso())
      .order("start_at")
      .limit(5),
  ]);
  if (messages.error) throw messages.error;
  if (upcoming.error) throw upcoming.error;
  const open = windowEnd(chat.last_inbound_at);
  const names = chat.contacts.patients.map((p) => p.name).join(", ");

  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <h1 className="text-xl font-semibold">{names || "New contact"}</h1>
      <p className="text-sm text-muted-foreground">{chat.contacts.phone ?? "No phone number shared"}</p>
      <LiveRefresh clinicId={membership.clinic_id} />
      <MarkRead id={id} unread={chat.unread} />
      {chat.contacts.opted_out_at && (
        <p role="alert" className="text-sm text-destructive">
          Opted out of messages. Phone them for delays and cancellations.
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3 text-sm">
        <span>{chat.mode === "human" ? "Staff are handling this chat." : "The bot is answering."}</span>
        <ActionForm
          key={chat.mode}
          action={chat.mode === "human" ? handBack : takeOver}
          submit={chat.mode === "human" ? "Hand back to bot" : "Take over"}
          variant="outline"
          className="flex flex-col gap-1"
        >
          <input type="hidden" name="id" value={id} />
        </ActionForm>
      </div>

      <ol aria-label="Messages" className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
        {messages.data.toReversed().map((m) => (
          <li key={m.id} className={m.direction === "out" ? "self-end" : "self-start"}>
            <div
              className={`rounded-lg px-3 py-2 break-words whitespace-pre-wrap ${m.direction === "out" ? "bg-primary text-primary-foreground" : "bg-muted"}`}
            >
              {m.body}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatDateTime(m.created_at)}
              {m.direction === "out" && ` · ${DELIVERY[m.status]}`}
              {m.kind === "staff" && " · staff"}
            </div>
          </li>
        ))}
      </ol>

      {open ? (
        <>
          <p className="text-sm text-muted-foreground">You can reply until {formatDateTime(new Date(open))}.</p>
          <ActionForm action={sendReply} submit="Send" reset>
            <input type="hidden" name="id" value={id} />
            <textarea
              name="body"
              aria-label="Reply"
              required
              maxLength={1000}
              rows={3}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </ActionForm>
        </>
      ) : (
        <section className="flex flex-col gap-2">
          <p className="text-sm">
            More than 24 hours have passed since they wrote, so WhatsApp allows only approved templates.
          </p>
          {upcoming.data.length === 0 && (
            <p className="text-sm text-muted-foreground">They have no upcoming appointment to send. Phone them.</p>
          )}
          {upcoming.data.map((a) => (
            <ActionForm
              key={a.id}
              action={sendDetails}
              submit={`Send details: ${a.patients.name}, ${formatDateTime(a.start_at)}`}
              variant="outline"
              className="flex flex-col items-start gap-1"
            >
              <input type="hidden" name="id" value={a.id} />
            </ActionForm>
          ))}
        </section>
      )}
    </div>
  );
}
