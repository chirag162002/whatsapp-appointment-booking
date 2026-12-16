import { notFound } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { simulatorAllowed } from "@/lib/razorpay/client";

export default async function SimulatedPayPage({ params }: PageProps<"/dev/pay/[id]">) {
  if (!simulatorAllowed()) notFound();
  await requireMember(["owner", "receptionist"]);
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("payments").select("amount_paise, status").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) notFound();

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold tracking-tight">Simulated payment</h1>
      <p className="text-sm text-muted-foreground">No money moves.</p>
      <p>{formatRupees(data.amount_paise)}</p>
      {data.status === "created" ? (
        <form action="/api/dev/pay" method="post">
          <input type="hidden" name="id" value={id} />
          <Button type="submit">Pay now</Button>
        </form>
      ) : (
        <p role="status">This link is {data.status}.</p>
      )}
    </main>
  );
}
