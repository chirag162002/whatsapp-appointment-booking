// One person's data, for the owner to hand over. The database checks and audits.
import { z } from "zod";
import { getViewer, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export async function GET(_: Request, { params }: RouteContext<"/api/exports/data/[id]">) {
  if (!(await getViewer())) return new Response("Sign in first.", { status: 401 });
  await requireMember(["owner"]);
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("export_contact_data", { p_id: id });
  if (error?.message === "FORBIDDEN") return new Response("Not found", { status: 404 });
  if (error) throw error;
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="data-${id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
