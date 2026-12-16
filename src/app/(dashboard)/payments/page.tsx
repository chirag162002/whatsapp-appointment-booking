import Link from "next/link";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { PAYMENT_FIELDS, PaymentList, type PaymentRow } from "@/features/payments/list";
import { canRefund } from "@/features/payments/roles";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

const FILTERS = [
  ["all", "All"],
  ["attention", "Needs attention"],
  ["created", "Waiting"],
  ["paid", "Paid"],
] as const;

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const show = String((await searchParams).show ?? "all");
  const supabase = await createClient();
  let query = supabase
    .from("payments")
    .select(`${PAYMENT_FIELDS}, appointments(id, patients(name))`)
    .eq("clinic_id", membership.clinic_id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (show === "attention") query = query.not("attention", "is", null);
  if (show === "created" || show === "paid") query = query.eq("status", show);
  const { data, error } = await query;
  if (error) throw error;

  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Payments</h1>
      <LiveRefresh clinicId={membership.clinic_id} />
      <nav aria-label="Filter" className="flex flex-wrap gap-3 text-sm">
        {FILTERS.map(([value, label]) => (
          <Link
            key={value}
            href={`/payments?show=${value}`}
            aria-current={show === value ? "page" : undefined}
            className={show === value ? "font-semibold" : "underline"}
          >
            {label}
          </Link>
        ))}
      </nav>
      {data.length === 0 && <p className="surface p-4 text-sm">No payments here.</p>}
      <PaymentList payments={data as unknown as PaymentRow[]} canRefund={canRefund(membership)} />
    </div>
  );
}
