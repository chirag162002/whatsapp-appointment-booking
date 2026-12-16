import { createClient } from "@/lib/db/server";

/** By phone if the text looks like a number, otherwise by name. */
export async function searchPatients(clinicId: string, text: string, limit = 25) {
  const supabase = await createClient();
  const q = text.trim().slice(0, 80);
  let query = supabase
    .from("patients")
    .select("id, name, relation, contacts!inner(phone)")
    .eq("clinic_id", clinicId)
    .is("merged_into", null)
    .order("name")
    .limit(limit);
  const digits = q.replace(/[\s\-+()]/g, "");
  if (/^\d{3,}$/.test(digits)) {
    query = query.like("contacts.phone", `%${digits.replace(/^0/, "")}%`);
  } else if (q) {
    query = query.ilike("name", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
