import Link from "next/link";
import { formatRupees } from "@/lib/money";
import { estimatedPaise } from "./usage";

type Row = { clinic_id: string; clinic_name: string; category: string; messages: number };

export function UsageTable({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <p className="text-sm">No messages this month.</p>;
  const total = rows.reduce((sum, r) => sum + estimatedPaise(r.category, r.messages), 0);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 pr-3 font-normal">Clinic</th>
            <th className="py-1 pr-3 font-normal">Category</th>
            <th className="py-1 pr-3 font-normal">Messages</th>
            <th className="py-1 font-normal">Estimate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.clinic_id}:${r.category}`} className="border-t">
              <td className="py-1 pr-3">
                <Link href={`/platform/clinics/${r.clinic_id}`} className="underline">
                  {r.clinic_name}
                </Link>
              </td>
              <td className="py-1 pr-3">{r.category}</td>
              <td className="py-1 pr-3">{r.messages}</td>
              <td className="py-1">{formatRupees(estimatedPaise(r.category, r.messages))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm">
        Total about {formatRupees(total)}. Clinics pay Meta directly. Rates are estimates that include 18% GST and
        ignore any free allowance.
      </p>
    </div>
  );
}
