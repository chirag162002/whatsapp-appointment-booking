// Saves what Meta sends, one row per message or status, before anything acts on it.
import { z } from "zod";
import type { Json } from "@/lib/db/types";
import { must, type Db } from "@/features/bot/data";

const change = z.object({
  field: z.string(),
  value: z.looseObject({
    metadata: z.looseObject({ phone_number_id: z.string() }).optional(),
    messages: z.array(z.looseObject({ id: z.string() })).optional(),
    statuses: z.array(z.looseObject({ id: z.string(), status: z.string() })).optional(),
  }),
});
const body = z.object({
  entry: z.array(z.object({ id: z.string(), changes: z.array(change) })),
});

const KEPT = ["id", "from", "from_user_id", "type", "timestamp", "interactive", "button", "context"];

/**
 * Only what the bot reads is kept. Files are never fetched, and their ids and
 * captions are dropped, so nothing a patient attaches is stored.
 */
function trim(message: Record<string, unknown>) {
  const kept = Object.fromEntries(Object.entries(message).filter(([k]) => KEPT.includes(k)));
  const words = (message.text as { body?: unknown } | undefined)?.body;
  if (typeof words === "string") kept.text = { body: words.slice(0, 500) };
  return kept;
}

type Event = {
  event_key: string;
  account: { number?: string; waba?: string };
  sender: string;
  payload: NonNullable<Json>;
};

function events(input: z.infer<typeof body>): Event[] {
  return input.entry.flatMap((entry) =>
    entry.changes.flatMap(({ field, value }): Event[] => {
      const account = { number: value.metadata?.phone_number_id, waba: entry.id };
      if (field === "messages") {
        return [
          ...(value.messages ?? []).map((m) => ({
            event_key: `msg:${m.id}`,
            account,
            sender: String(m.from_user_id ?? m.from ?? ""),
            payload: { type: "message", message: trim(m) } as NonNullable<Json>,
          })),
          ...(value.statuses ?? []).map((s) => ({
            event_key: `status:${s.id}:${s.status}`,
            account,
            sender: s.id,
            payload: { type: "status", status: s } as NonNullable<Json>,
          })),
        ];
      }
      if (field === "message_template_status_update") {
        const name = `${value.message_template_name}:${value.message_template_language}`;
        return [
          {
            event_key: `template:${entry.id}:${name}:${value.event}`,
            account: { waba: entry.id },
            sender: name,
            payload: { type: "template", value } as NonNullable<Json>,
          },
        ];
      }
      return [];
    }),
  );
}

/** Stores a verified webhook body. The same event arriving again is ignored. */
export async function storeWebhook(db: Db, rawBody: string) {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return 0;
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) return 0;
  const found = events(parsed.data);
  if (!found.length) return 0;

  const accounts = must(await db.from("whatsapp_accounts").select("clinic_id, phone_number_id, waba_id"));
  const rows = found.map((e) => {
    const clinic = accounts.find((a) =>
      e.account.number ? a.phone_number_id === e.account.number : a.waba_id === e.account.waba,
    );
    return {
      event_key: e.event_key,
      clinic_id: clinic?.clinic_id ?? null,
      sender: e.sender,
      payload: e.payload,
      // An unknown number is kept for investigation and never processed.
      processed_at: clinic ? null : new Date().toISOString(),
    };
  });
  must(
    await db.from("webhook_events").upsert(rows, { onConflict: "provider,event_key", ignoreDuplicates: true }),
  );
  return rows.length;
}
