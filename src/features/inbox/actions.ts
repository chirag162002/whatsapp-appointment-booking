"use server";

// Inbox, failed messages, follow-ups, broadcasts and reminder settings.
// Who may do what is decided inside each database function.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { kickJobs } from "@/lib/jobs";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { error: { message: string; code?: string } | null };

async function run<T>(
  schema: z.ZodType<T>,
  form: FormData,
  call: (db: Db, input: T, clinicId: string) => PromiseLike<Result>,
  message: string,
): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Check what you entered.");
  const { membership } = await requireMember();
  const { error } = await call(await createClient(), parsed.data, membership.clinic_id);
  if (error) return fromDbError(error);
  kickJobs();
  revalidatePath("/", "layout");
  return success(message);
}

const byId = z.object({ id: z.uuid() });
const serial = z.coerce.number().int().positive();

export async function markRead(id: string) {
  await requireMember(["owner", "receptionist"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_read", { p_conversation: z.uuid().parse(id) });
  // A suspended clinic can still read its chats.
  if (!error) revalidatePath("/inbox");
}

export async function takeOver(_: ActionState, form: FormData) {
  return run(byId, form, (db, i) => db.rpc("take_over", { p_conversation: i.id }), "You have this chat.");
}

export async function sendReply(_: ActionState, form: FormData) {
  return run(
    byId.extend({ body: z.string().trim().min(1).max(1000) }),
    form,
    (db, i) => db.rpc("send_reply", { p_conversation: i.id, p_body: i.body }),
    "Sent.",
  );
}

export async function sendDetails(_: ActionState, form: FormData) {
  return run(byId, form, (db, i) => db.rpc("send_details", { p_appointment: i.id }), "Sending.");
}

export async function retryMessage(_: ActionState, form: FormData) {
  return run(z.object({ id: serial }), form, (db, i) => db.rpc("retry_message", { p_message: i.id }), "Trying again.");
}

export async function markHandled(_: ActionState, form: FormData) {
  return run(
    z.object({ message: serial.optional(), notice: serial.optional() }),
    form,
    (db, i) => db.rpc("mark_handled", { p_message: i.message, p_notice: i.notice }),
    "Done.",
  );
}

export async function scheduleFollowUp(_: ActionState, form: FormData) {
  return run(
    z.object({ patientId: z.uuid(), doctorId: z.uuid(), due: z.iso.date() }),
    form,
    (db, i) => db.rpc("schedule_follow_up", { p_patient: i.patientId, p_doctor: i.doctorId, p_due: i.due }),
    "Reminder scheduled.",
  );
}

export async function cancelFollowUp(_: ActionState, form: FormData) {
  return run(byId, form, (db, i) => db.rpc("cancel_follow_up", { p_id: i.id }), "Cancelled.");
}

export async function sendBroadcast(_: ActionState, form: FormData) {
  return run(
    z.object({ body: z.string().trim().min(1).max(500), sure: z.literal("on") }),
    form,
    (db, i, clinic) => db.rpc("send_broadcast", { p_clinic: clinic, p_body: i.body }),
    "Sending.",
  );
}

export async function saveNotifications(_: ActionState, form: FormData) {
  return run(
    z.object({
      remind24: z.literal("on").optional(),
      remind2: z.literal("on").optional(),
      cutoff: z.coerce.number().int().min(0).max(2880),
    }),
    form,
    (db, i, clinic) =>
      db.rpc("save_notification_settings", {
        p_clinic: clinic,
        p_remind_24h: Boolean(i.remind24),
        p_remind_2h: Boolean(i.remind2),
        p_cancel_cutoff_min: i.cutoff,
      }),
    "Saved.",
  );
}

export async function resumeSending(_: ActionState, form: FormData) {
  return run(z.object({}), form, (db, _i, clinic) => db.rpc("resume_sending", { p_clinic: clinic }), "Sending again.");
}
