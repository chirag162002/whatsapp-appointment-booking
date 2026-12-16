"use server";

import { z } from "zod";
import { run } from "@/lib/action";
import type { ActionState } from "@/lib/action-state";

const id = z.object({ id: z.uuid() });

export async function addDataRequest(_: ActionState, form: FormData) {
  return run(
    id.extend({ type: z.enum(["access", "correction", "deletion", "grievance"]) }),
    form,
    (db, i) => db.rpc("add_data_request", { p_contact: i.id, p_type: i.type }),
    "Request recorded.",
  );
}

export async function closeDataRequest(_: ActionState, form: FormData) {
  return run(
    id.extend({ status: z.enum(["done", "refused"]) }),
    form,
    (db, i) => db.rpc("close_data_request", { p_id: i.id, p_status: i.status }),
    "Saved.",
  );
}

export async function eraseContact(_: ActionState, form: FormData) {
  return run(
    id.extend({ sure: z.literal("on") }),
    form,
    (db, i) => db.rpc("erase_contact", { p_id: i.id }),
    "Erased.",
  );
}
