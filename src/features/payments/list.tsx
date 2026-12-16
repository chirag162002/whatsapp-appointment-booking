import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import type { Database } from "@/lib/db/types";
import { formatRupees } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { refundPayment, resolvePayment } from "./actions";

export type PaymentRow = Database["public"]["Tables"]["payments"]["Row"] & {
  refunds: { amount_paise: number; status: string }[];
  appointments?: { id: string; patients: { name: string } };
};

export const PAYMENT_FIELDS = "*, refunds(amount_paise, status)";

const STATUS: Record<string, string> = {
  created: "Waiting for payment",
  paid: "Paid",
  expired: "Link expired",
  cancelled: "Link cancelled",
  failed: "Link could not be made",
};
const ATTENTION: Record<string, string> = {
  slot_gone: "Paid after the time was given away. Book another time or refund.",
  refund_due: "The appointment was cancelled. Refund if it is owed.",
  paid_twice: "Paid more than once. Refund the extra.",
  amount_mismatch: "The amount received differs from the amount asked.",
};

export const netPaid = (p: PaymentRow) =>
  p.status === "paid"
    ? p.amount_paise - p.refunds.filter((r) => r.status !== "failed").reduce((a, r) => a + r.amount_paise, 0)
    : 0;

export function PaymentList({ payments, canRefund }: { payments: PaymentRow[]; canRefund: boolean }) {
  return (
    <ul className="divide-y text-sm">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-col gap-1 py-2">
          {p.appointments && (
            <Link href={`/appointments/${p.appointments.id}`} className="underline">
              {p.appointments.patients.name}
            </Link>
          )}
          <span>
            {formatRupees(p.amount_paise)} · {p.method} · {STATUS[p.status]} ·{" "}
            {formatDateTime(p.paid_at ?? p.created_at)}
          </span>
          {p.refunds.map((r, i) => (
            <span key={i} className="text-muted-foreground">
              Refund {formatRupees(r.amount_paise)}: {r.status}
            </span>
          ))}
          {p.status === "created" && p.link_url && <span className="break-all">{p.link_url}</span>}
          {p.receipt_no && (
            <Link href={`/payments/${p.id}`} className="underline">
              Receipt {p.receipt_no}
            </Link>
          )}
          {p.attention && (
            <div className="flex flex-col items-start gap-1">
              <span className="text-destructive">{ATTENTION[p.attention]}</span>
              <ActionForm action={resolvePayment} submit="Mark handled" variant="outline">
                <input type="hidden" name="id" value={p.id} />
              </ActionForm>
            </div>
          )}
          {canRefund && netPaid(p) > 0 && (
            <details>
              <summary className="cursor-pointer">Refund</summary>
              <ActionForm action={refundPayment} submit="Refund" variant="destructive">
                <input type="hidden" name="id" value={p.id} />
                <label className="flex flex-col gap-1">
                  Amount in rupees
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    defaultValue={(netPaid(p) / 100).toFixed(2)}
                    className="h-9 rounded-md border bg-background px-2"
                  />
                </label>
                {p.method !== "online" && <p>Give the money back yourself; this only records it.</p>}
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="sure" required /> Refund this amount
                </label>
              </ActionForm>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
