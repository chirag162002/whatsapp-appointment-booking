"use server";

// Who may do this is decided again inside each database function.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { rupeesToPaise } from "@/lib/money";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { error: { message: string; code?: string } | null };

async function run<T>(schema: z.ZodType<T>, form: FormData, call: (db: Db, input: T) => PromiseLike<Result>) {
  await requirePlatformAdmin();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Check what you entered.");
  const { error } = await call(await createClient(), parsed.data);
  if (error) return fromDbError(error);
  revalidatePath("/platform", "layout");
  return success("Saved.");
}

const rupees = z.string().transform((value, ctx) => {
  const paise = rupeesToPaise(value);
  if (paise === null) ctx.addIssue("Not an amount");
  return paise ?? 0;
});

export async function savePlan(_: ActionState, form: FormData) {
  return run(
    z.object({ name: z.string().trim().min(2).max(60), price: rupees, period: z.enum(["monthly", "yearly"]) }),
    form,
    (db, i) => db.rpc("save_plan", { p_name: i.name, p_price: i.price, p_period: i.period }),
  );
}

export async function setSubscription(_: ActionState, form: FormData) {
  return run(z.object({ clinicId: z.uuid(), planId: z.uuid() }), form, (db, i) =>
    db.rpc("set_subscription", { p_clinic: i.clinicId, p_plan: i.planId }),
  );
}

export async function createInvoice(_: ActionState, form: FormData) {
  return run(
    z
      .object({ clinicId: z.uuid(), amount: rupees, start: z.iso.date(), end: z.iso.date(), due: z.iso.date() })
      .refine((i) => i.end >= i.start && i.amount > 0),
    form,
    (db, i) =>
      db.rpc("create_invoice", {
        p_clinic: i.clinicId,
        p_amount: i.amount,
        p_start: i.start,
        p_end: i.end,
        p_due: i.due,
      }),
  );
}

export async function closeInvoice(_: ActionState, form: FormData) {
  return run(z.object({ id: z.uuid(), status: z.enum(["paid", "void"]), sure: z.literal("on") }), form, (db, i) =>
    db.rpc("close_invoice", { p_id: i.id, p_status: i.status }),
  );
}
