// Everything held about one phone number, as a file, when that person asks.
// Runs as the signed-in owner; the database checks and records it.
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const input = z.object({ patientId: z.uuid() });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return new Response("Forbidden", { status: 403 });
  }
  const membership = (await getViewer())?.membership;
  const parsed = input.safeParse(Object.fromEntries(await request.formData()));
  if (membership?.role !== "owner" || !parsed.success) return new Response("Forbidden", { status: 403 });

  const db = await createClient();
  const patient = await db.from("patients").select("contact_id").eq("id", parsed.data.patientId).maybeSingle();
  if (!patient.data) return new Response("Not found", { status: 404 });
  const added = await db.rpc("add_data_request", { p_contact: patient.data.contact_id, p_type: "access" });
  if (added.error) throw added.error;
  const request_ = await db
    .from("data_requests")
    .select("id")
    .eq("contact_id", patient.data.contact_id)
    .eq("type", "access")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (request_.error) throw request_.error;
  const data = await db.rpc("export_contact_data", { p_id: request_.data.id });
  if (data.error) throw data.error;
  await db.rpc("close_data_request", { p_id: request_.data.id, p_status: "done" });

  return new Response(JSON.stringify(data.data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="patient-data.json"',
      "Cache-Control": "no-store",
    },
  });
}
