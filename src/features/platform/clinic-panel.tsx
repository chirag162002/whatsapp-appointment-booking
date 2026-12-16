// Plan, invoices, WhatsApp state and this month's usage for one clinic.
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { todayIst } from "@/lib/time";
import { createInvoice, setSubscription } from "./actions";
import { InvoiceList } from "./invoices";
import { UsageTable } from "./usage-table";

const connection = z.object({
  account: z.object({ phone: z.string(), status: z.string(), note: z.string() }).nullable(),
  templates: z.array(z.object({ name: z.string(), language: z.string(), status: z.string() })),
});

export async function ClinicPanel({ clinicId }: { clinicId: string }) {
  const supabase = await createClient();
  const [state, usage, plans, subscription, invoices] = await Promise.all([
    supabase.rpc("platform_connection", { p_clinic: clinicId }),
    supabase.rpc("platform_usage", { p_month: todayIst() }),
    supabase.from("plans").select("*").eq("active", true).order("name"),
    supabase.from("subscriptions").select("plan_id").eq("clinic_id", clinicId).maybeSingle(),
    supabase.from("invoices").select("*").eq("clinic_id", clinicId).order("number", { ascending: false }),
  ]);
  for (const result of [state, usage, plans, subscription, invoices]) {
    if (result.error) throw result.error;
  }
  const { account, templates } = connection.parse(state.data);
  const plan = plans.data!.find((p) => p.id === subscription.data?.plan_id);

  return (
    <>
      <section className="flex flex-col gap-1 text-sm">
        <h2 className="text-base font-medium">WhatsApp</h2>
        <p>
          {account
            ? `${account.phone || "Number connected"}: ${account.status}${account.note && `, ${account.note}`}`
            : "Not connected."}
        </p>
        <ul>
          {templates.map((t) => (
            <li key={`${t.name}:${t.language}`}>
              {t.name} ({t.language}): {t.status}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-bold">Messages this month</h2>
        <UsageTable rows={usage.data!.filter((r) => r.clinic_id === clinicId)} />
      </section>
      <section aria-label="Billing" className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Billing</h2>
        <p className="text-sm">{plan ? `Plan: ${plan.name}` : "No plan."}</p>
        {plans.data!.length > 0 && (
          <ActionForm key={plan?.id} action={setSubscription} submit="Set plan">
            <input type="hidden" name="clinicId" value={clinicId} />
            <select
              name="planId"
              aria-label="Plan"
              defaultValue={plan?.id}
              className="h-9 rounded-md border bg-field px-2 text-sm"
            >
              {plans.data!.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}: {formatRupees(p.price_paise)} {p.period}
                </option>
              ))}
            </select>
          </ActionForm>
        )}
        <details>
          <summary className="cursor-pointer text-sm">New invoice</summary>
          <ActionForm action={createInvoice} submit="Create invoice">
            <input type="hidden" name="clinicId" value={clinicId} />
            <Field
              label="Amount in rupees"
              name="amount"
              inputMode="decimal"
              defaultValue={plan ? (plan.price_paise / 100).toFixed(2) : ""}
              required
            />
            <Field label="Period from" name="start" type="date" required />
            <Field label="Period to" name="end" type="date" required />
            <Field label="Due on" name="due" type="date" required />
          </ActionForm>
        </details>
        <InvoiceList invoices={invoices.data!} />
      </section>
    </>
  );
}
