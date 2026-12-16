import Link from "next/link";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime } from "@/lib/time";

const FILTERS = [
  ["all", "All"],
  ["unread", "Unread"],
  ["human", "Needs staff"],
] as const;

export default async function InboxPage({ searchParams }: PageProps<"/inbox">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const show = String((await searchParams).show ?? "all");
  const supabase = await createClient();
  let query = supabase
    .from("conversations")
    .select("id, mode, unread, updated_at, contacts(phone, patients(name)), messages(body, direction)")
    .eq("clinic_id", membership.clinic_id)
    .order("updated_at", { ascending: false })
    .order("id", { referencedTable: "messages", ascending: false })
    .limit(1, { referencedTable: "messages" })
    .limit(100);
  if (show === "unread") query = query.eq("unread", true);
  if (show === "human") query = query.eq("mode", "human");
  const { data, error } = await query;
  if (error) throw error;

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Inbox</h1>
      <LiveRefresh clinicId={membership.clinic_id} />
      <nav aria-label="Filter" className="flex gap-3 text-sm">
        {FILTERS.map(([value, label]) => (
          <Link
            key={value}
            href={`/inbox?show=${value}`}
            aria-current={show === value ? "page" : undefined}
            className={show === value ? "font-semibold" : "underline"}
          >
            {label}
          </Link>
        ))}
      </nav>
      {data.length === 0 && <p className="surface p-4 text-sm">No chats here.</p>}
      <ul className="divide-y">
        {data.map((c) => (
          <li key={c.id}>
            <Link href={`/inbox/${c.id}`} className="flex flex-col gap-0.5 py-3 text-sm">
              <span className="flex flex-wrap justify-between gap-2">
                <span className={c.unread ? "font-semibold" : ""}>
                  {c.contacts.patients.map((p) => p.name).join(", ") || c.contacts.phone || "New contact"}
                </span>
                <span className="text-muted-foreground">{formatDateTime(c.updated_at)}</span>
              </span>
              <span className="truncate text-muted-foreground">
                {c.messages[0]?.direction === "out" && "Sent: "}
                {c.messages[0]?.body}
              </span>
              <span className="flex gap-2 text-xs">
                {c.unread && <strong>Unread</strong>}
                {c.mode === "human" && <strong className="text-destructive">Needs staff</strong>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
