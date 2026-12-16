import { z } from "zod";
import { Button } from "@/components/ui/button";
import { UsageTable } from "@/features/platform/usage-table";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { todayIst } from "@/lib/time";

const monthInput = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export default async function UsagePage({ searchParams }: PageProps<"/platform/usage">) {
  await requirePlatformAdmin();
  const month = monthInput.safeParse((await searchParams).month).data ?? todayIst().slice(0, 7);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("platform_usage", { p_month: `${month}-01` });
  if (error) throw error;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Usage</h1>
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Month
          <input type="month" name="month" defaultValue={month} className="h-9 rounded-md border bg-field px-2" />
        </label>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>
      <UsageTable rows={data} />
    </div>
  );
}
