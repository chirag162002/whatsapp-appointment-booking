import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { savePlan } from "@/features/platform/actions";
import { InvoiceList, isOverdue } from "@/features/platform/invoices";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";

export default async function BillingPage({ searchParams }: PageProps<"/platform/billing">) {
  await requirePlatformAdmin();
  const overdueOnly = (await searchParams).show === "overdue";
  const supabase = await createClient();
  const [plans, invoices] = await Promise.all([
    supabase.from("plans").select("*").order("name"),
    supabase.from("invoices").select("*, clinics(name)").order("number", { ascending: false }).limit(200),
  ]);
  if (plans.error) throw plans.error;
  if (invoices.error) throw invoices.error;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight">Plans and invoices</h1>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Plans</h2>
        {plans.data.length === 0 && <p className="text-sm">No plans yet.</p>}
        <ul className="text-sm">
          {plans.data.map((p) => (
            <li key={p.id}>
              {p.name}: {formatRupees(p.price_paise)} {p.period}
            </li>
          ))}
        </ul>
        <ActionForm action={savePlan} submit="Save plan">
          <Field label="Plan name" name="name" required minLength={2} />
          <Field label="Price in rupees" name="price" inputMode="decimal" required />
          <label className="flex flex-col gap-1 text-sm">
            Charged
            <select name="period" className="h-9 rounded-md border bg-field px-2">
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
        </ActionForm>
        <p className="text-sm text-muted-foreground">Saving an existing name changes its price.</p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-bold">Invoices</h2>
        <nav className="flex gap-3 text-sm">
          <Link href="/platform/billing" className={overdueOnly ? "underline" : "font-semibold"}>
            All
          </Link>
          <Link href="/platform/billing?show=overdue" className={overdueOnly ? "font-semibold" : "underline"}>
            Overdue
          </Link>
        </nav>
        <p className="text-sm text-muted-foreground">Create invoices from a clinic&apos;s page.</p>
        <InvoiceList invoices={overdueOnly ? invoices.data.filter(isOverdue) : invoices.data} />
      </section>
    </div>
  );
}
