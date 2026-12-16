import Link from "next/link";
import { createClient } from "@/lib/db/server";

/** Shown on every screen while patients are missing messages. */
export async function MessageAlerts({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const [account, failed, unsent] = await Promise.all([
    supabase.from("whatsapp_accounts").select("status").eq("clinic_id", clinicId).maybeSingle(),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", clinicId)
      .in("status", ["failed", "unknown"])
      .is("handled_at", null),
    supabase
      .from("notices")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", clinicId)
      .in("kind", ["cancelled", "delay", "rescheduled"])
      .not("problem", "is", null)
      .is("handled_at", null),
  ]);
  const count = (failed.count ?? 0) + (unsent.count ?? 0);

  return (
    <>
      {account.data?.status === "problem" && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          WhatsApp has a problem and messages are paused. The owner should check the WhatsApp page.
        </p>
      )}
      {count > 0 && (
        <p role="alert" className="bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <Link href="/messages/failed" className="underline">
            {count} {count === 1 ? "message" : "messages"} did not arrive
          </Link>
        </p>
      )}
    </>
  );
}
