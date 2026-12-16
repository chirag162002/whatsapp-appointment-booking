"use server";

import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { searchPatients } from "./search";

/** For the search box. Row-level security decides whose patients are found. */
export async function findPatients(text: string) {
  const q = z.string().trim().min(2).max(80).safeParse(text);
  if (!q.success) return [];
  const { membership } = await requireMember();
  const found = await searchPatients(membership.clinic_id, q.data, 8);
  return found.map((p) => ({ id: p.id, name: p.name, phone: p.contacts.phone }));
}
