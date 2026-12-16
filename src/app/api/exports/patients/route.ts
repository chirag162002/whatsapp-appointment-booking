import { getViewer, requireMember } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { createClient } from "@/lib/db/server";
import { todayIst } from "@/lib/time";

const PAGE = 1000; // the API's row limit

export async function GET() {
  if (!(await getViewer())) return new Response("Sign in first.", { status: 401 });
  const { membership } = await requireMember(["owner", "receptionist"]);
  const supabase = await createClient();

  // Checks the permission and writes the audit entry before anything is read.
  const allowed = await supabase.rpc("authorize_export", { p_clinic: membership.clinic_id });
  if (allowed.error?.message === "FORBIDDEN") {
    return new Response("Ask your clinic owner.", { status: 403 });
  }
  if (allowed.error) throw allowed.error;

  const rows: (string | number | null)[][] = [["Name", "Phone", "Relation", "Birth year", "Added"]];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("patients")
      .select("name, relation, birth_year, created_at, contacts(phone)")
      .eq("clinic_id", membership.clinic_id)
      .is("merged_into", null)
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const p of data) {
      const added = p.created_at.slice(0, 10);
      rows.push([p.name, p.contacts.phone, p.relation, p.birth_year, added]);
    }
    if (data.length < PAGE) break;
  }

  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="patients-${todayIst()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
