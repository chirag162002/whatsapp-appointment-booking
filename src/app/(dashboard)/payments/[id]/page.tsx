import { notFound } from "next/navigation";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

/** A receipt to print from the browser. */
export default async function ReceiptPage({ params }: PageProps<"/payments/[id]">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("payments")
    .select(
      "amount_paise, method, receipt_no, paid_at, refunds(amount_paise, status), " +
        "appointments(start_at, patients(name), doctors(display_name), branches(name, address, phone))",
    )
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .eq("status", "paid")
    .returns<
      {
        amount_paise: number;
        method: string;
        receipt_no: number;
        paid_at: string;
        refunds: { amount_paise: number; status: string }[];
        appointments: {
          start_at: string;
          patients: { name: string };
          doctors: { display_name: string };
          branches: { name: string; address: string; phone: string };
        };
      }[]
    >()
    .maybeSingle();
  if (error) throw error;
  if (!p) notFound();
  const a = p.appointments;
  const rows = [
    ["Receipt number", p.receipt_no],
    ["Date", formatDateTime(p.paid_at)],
    ["Patient", a.patients.name],
    ["Doctor", a.doctors.display_name],
    ["Visit", formatDateTime(a.start_at)],
    ["Paid by", p.method],
    ["Amount", formatRupees(p.amount_paise)],
    ...p.refunds.filter((r) => r.status === "processed").map((r) => ["Refunded", formatRupees(r.amount_paise)]),
  ];

  return (
    <div className="flex max-w-md flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{membership.clinics.name}</h1>
      <p className="text-sm">{[a.branches.name, a.branches.address, a.branches.phone].filter(Boolean).join(", ")}</p>
      <h2 className="text-base font-bold">Receipt</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map(([label, value], i) => (
          <div key={i} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">This is not a tax invoice.</p>
    </div>
  );
}
