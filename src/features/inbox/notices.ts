import { createClient } from "@/lib/db/server";

/** What the bell in the top bar lists. */
export async function listNotices(clinicId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("conversations")
    .select("id", { count: "exact", head: true })
    .eq("clinic_id", clinicId)
    .eq("mode", "human")
    .eq("unread", true);
  if (error) throw error;
  return count ? [{ href: "/inbox?show=human", label: `${count} ${count === 1 ? "chat needs" : "chats need"} staff` }] : [];
}
