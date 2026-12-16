// A form action that calls one database function: validate, call, report.
// Who may do what is decided inside the function.
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { failure, fromDbError, success, type ActionState } from "@/lib/action-state";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { kickJobs } from "@/lib/jobs";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { error: { message: string; code?: string } | null };

export async function run<T>(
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
