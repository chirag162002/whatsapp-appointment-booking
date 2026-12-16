// A stand-in for Meta while developing. Builds the webhook Meta would send,
// signs it and runs it through the real code. Off when messages are real.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { connectAccount } from "@/features/whatsapp/connect";
import { storeWebhook } from "@/features/whatsapp/webhook";
import { drain } from "@/features/whatsapp/worker";
import { requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/db/admin";
import { whatsappMode } from "@/lib/env";

async function clinic() {
  if (whatsappMode() !== "simulator" || process.env.VERCEL_ENV === "production") return null;
  const { membership } = await requireMember(["owner", "receptionist"]);
  return membership.clinic_id;
}

const phoneNumber = z.string().regex(/^91[6-9]\d{9}$/);
const input = z.object({
  phone: phoneNumber,
  text: z.string().min(1).max(500).optional(),
  choice: z.object({ id: z.string().max(200), title: z.string().max(200) }).optional(),
});

async function thread(clinicId: string, phone: string) {
  const db = createAdminClient();
  const contact = await db.from("contacts").select("id").eq("clinic_id", clinicId).eq("phone", `+${phone}`).maybeSingle();
  if (!contact.data) return [];
  const conversation = await db.from("conversations").select("id").eq("contact_id", contact.data.id).maybeSingle();
  if (!conversation.data) return [];
  const { data, error } = await db
    .from("messages")
    .select("id, direction, body, payload, status")
    .eq("conversation_id", conversation.data.id)
    .order("id", { ascending: false })
    .limit(60);
  if (error) throw error;
  return data.reverse();
}

export async function GET(request: Request) {
  const clinicId = await clinic();
  if (!clinicId) return new Response("Not found", { status: 404 });
  const phone = phoneNumber.safeParse(new URL(request.url).searchParams.get("phone"));
  return Response.json(phone.success ? await thread(clinicId, phone.data) : []);
}

export async function POST(request: Request) {
  const clinicId = await clinic();
  if (!clinicId) return new Response("Not found", { status: 404 });
  const parsed = input.safeParse(await request.json());
  if (!parsed.success) return new Response("Invalid", { status: 422 });
  const { phone, text, choice } = parsed.data;
  const db = createAdminClient();

  let account = (await db.from("whatsapp_accounts").select("phone_number_id, waba_id").eq("clinic_id", clinicId).maybeSingle()).data;
  if (!account) {
    account = { phone_number_id: `sim-${clinicId}`, waba_id: `sim-${clinicId}` };
    await connectAccount(db, {
      clinicId,
      wabaId: account.waba_id,
      phoneNumberId: account.phone_number_id,
      token: "simulator",
      register: false,
    });
  }

  const message = {
    from: phone,
    from_user_id: `SIM.${phone}`,
    id: `wamid.sim.${randomUUID()}`,
    timestamp: String(Math.floor(Date.now() / 1000)),
    ...(choice
      ? { type: "interactive", interactive: { type: "list_reply", list_reply: choice } }
      : { type: "text", text: { body: text ?? "Hi" } }),
  };
  await storeWebhook(
    db,
    JSON.stringify({
      entry: [
        {
          id: account.waba_id,
          changes: [{ field: "messages", value: { metadata: { phone_number_id: account.phone_number_id }, messages: [message] } }],
        },
      ],
    }),
  );
  await drain(db);
  return Response.json(await thread(clinicId, phone));
}
