// Money for one appointment, on its page.
import { ActionForm } from "@/components/action-form";
import type { Membership } from "@/features/payments/roles";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { recordPayment, sendPaymentLink } from "./actions";
import { netPaid, PAYMENT_FIELDS, PaymentList, type PaymentRow } from "./list";
import { canRefund } from "./roles";

type Props = { appointmentId: string; feePaise: number; status: string; membership: Membership };

export async function PaymentPanel({ appointmentId, feePaise, status, membership }: Props) {
  const supabase = await createClient();
  const [payments, account] = await Promise.all([
    supabase.from("payments").select(PAYMENT_FIELDS).eq("appointment_id", appointmentId).order("created_at"),
    supabase.from("razorpay_accounts").select("clinic_id").eq("clinic_id", membership.clinic_id).maybeSingle(),
  ]);
  if (payments.error) throw payments.error;
  if (account.error) throw account.error;
  const rows: PaymentRow[] = payments.data;
  const paid = rows.reduce((sum, p) => sum + netPaid(p), 0);
  const due = feePaise - paid;
  const open = ["booked", "checked_in", "with_doctor", "completed"].includes(status);

  return (
    <section aria-label="Payment" className="flex max-w-md flex-col gap-2">
      <h2 className="font-medium">Payment</h2>
      <p className="text-sm">
        Fee {formatRupees(feePaise)} · paid {formatRupees(paid)}
        {open && due > 0 && ` · due ${formatRupees(due)}`}
      </p>
      <PaymentList payments={rows} canRefund={canRefund(membership)} />
      {open && due > 0 && (
        <>
          <ActionForm key={due} action={recordPayment} submit="Record payment">
            <input type="hidden" name="id" value={appointmentId} />
            <label className="flex flex-col gap-1 text-sm">
              Amount in rupees
              <input
                name="amount"
                inputMode="decimal"
                required
                defaultValue={(due / 100).toFixed(2)}
                className="h-9 rounded-md border bg-background px-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Paid by
              <select name="method" className="h-9 rounded-md border bg-background px-2">
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
              </select>
            </label>
          </ActionForm>
          {account.data && due >= 100 && (
            <ActionForm action={sendPaymentLink} submit="Send payment link" variant="outline">
              <input type="hidden" name="id" value={appointmentId} />
            </ActionForm>
          )}
        </>
      )}
    </section>
  );
}
