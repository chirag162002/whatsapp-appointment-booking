"use server";

import { run } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";
import { z } from "zod";

/** Starts messages again once a fault at Meta has been fixed. */
export async function resumeSending(_: ActionState, form: FormData) {
  return run(z.object({}), form, (db, _input, clinic) => db.rpc("resume_sending", { p_clinic: clinic }), "Sending again.");
}
