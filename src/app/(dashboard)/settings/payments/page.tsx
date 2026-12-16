import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { savePayMode } from "@/features/payments/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { appUrl } from "@/lib/env";
import { simulatorAllowed } from "@/lib/razorpay/client";

const RESULTS: Record<string, string> = {
  saved: "Keys saved.",
  invalid: "Check the key ID (it starts rzp_test_ or rzp_live_) and both secrets.",
  refused: "Razorpay did not accept those keys.",
  error: "Could not save the keys.",
};
const BADGE: Record<string, string> = { test: "Test keys", live: "Live keys", simulator: "Simulated" };
const MODES = [
  ["clinic", "Pay at the clinic only"],
  ["optional", "Send a link after booking; paying is optional"],
  ["required", "Payment needed to confirm a chat booking"],
] as const;

export default async function PaymentSetupPage({ searchParams }: PageProps<"/settings/payments">) {
  const { membership } = await requireMember(["owner"]);
  const result = String((await searchParams).result ?? "");
  const supabase = await createClient();
  const [account, clinic] = await Promise.all([
    supabase.from("razorpay_accounts").select("*").eq("clinic_id", membership.clinic_id).maybeSingle(),
    supabase.from("clinics").select("pay_mode").eq("id", membership.clinic_id).single(),
  ]);
  if (account.error) throw account.error;
  if (clinic.error) throw clinic.error;
  const a = account.data;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Payments</h1>
      <p className="text-sm">
        Patients pay into your own Razorpay account. We never hold the money.
      </p>
      {RESULTS[result] && (
        <p role="status" className="text-sm">
          {RESULTS[result]}
        </p>
      )}
      {a ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Status</dt>
          <dd>{BADGE[a.mode]}</dd>
          <dt className="text-muted-foreground">Webhook address</dt>
          <dd className="break-all">{`${appUrl()}/api/webhooks/razorpay/${a.public_id}`}</dd>
          <dt className="text-muted-foreground">Events to select</dt>
          <dd className="break-words">
            payment_link.paid, payment_link.expired, payment_link.cancelled, refund.processed, refund.failed
          </dd>
        </dl>
      ) : (
        <p className="text-sm">Razorpay is not connected.</p>
      )}

      <ActionForm key={clinic.data.pay_mode} action={savePayMode} submit="Save" className="surface flex flex-col gap-3 p-4">
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="mb-1 font-medium">When patients book by chat</legend>
          {MODES.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input type="radio" name="mode" value={value} defaultChecked={clinic.data.pay_mode === value} />
              {label}
            </label>
          ))}
        </fieldset>
      </ActionForm>

      <form action="/api/payments/keys" method="post" className="surface flex flex-col gap-3 p-4">
        <h2 className="text-base font-bold">{a ? "Replace keys" : "Connect Razorpay"}</h2>
        <p className="text-sm text-muted-foreground">
          Keys are encrypted and never shown again. Choose the webhook secret yourself and enter the same one in
          Razorpay.
        </p>
        <Field label="Key ID" name="keyId" autoComplete="off" required />
        <Field label="Key secret" name="keySecret" type="password" autoComplete="off" required />
        <Field label="Webhook secret" name="webhookSecret" type="password" autoComplete="off" required />
        <Button type="submit">Save keys</Button>
      </form>
      {simulatorAllowed() && (
        <form action="/api/payments/keys" method="post">
          <input type="hidden" name="simulate" value="1" />
          <Button type="submit" variant="outline">
            Use simulated payments
          </Button>
        </form>
      )}
    </div>
  );
}
