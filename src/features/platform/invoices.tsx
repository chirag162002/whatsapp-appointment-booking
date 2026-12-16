import { ActionForm } from "@/components/action-form";
import { formatRupees } from "@/lib/money";
import { todayIst } from "@/lib/time";
import { closeInvoice } from "./actions";

export type Invoice = {
  id: string;
  number: number;
  amount_paise: number;
  period_start: string;
  period_end: string;
  due_on: string;
  status: string;
  clinics?: { name: string };
};

export const isOverdue = (i: Invoice) => i.status === "open" && i.due_on < todayIst();

export function InvoiceList({ invoices }: { invoices: Invoice[] }) {
  if (invoices.length === 0) return <p className="text-sm">No invoices.</p>;
  return (
    <ul className="divide-y text-sm">
      {invoices.map((i) => (
        <li key={i.id} className="flex flex-col items-start gap-1 py-2">
          <span>
            #{i.number} {i.clinics?.name} · {formatRupees(i.amount_paise)} · {i.period_start} to {i.period_end}
          </span>
          <span className={isOverdue(i) ? "text-destructive" : "text-muted-foreground"}>
            {isOverdue(i) ? "Overdue" : i.status} · due {i.due_on}
          </span>
          {i.status === "open" && (
            <details>
              <summary className="cursor-pointer">Close invoice</summary>
              <ActionForm action={closeInvoice} submit="Save invoice">
                <input type="hidden" name="id" value={i.id} />
                <select name="status" aria-label="Outcome" className="h-9 rounded-md border bg-background px-2">
                  <option value="paid">Paid</option>
                  <option value="void">Withdrawn</option>
                </select>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="sure" required /> This cannot be undone
                </label>
              </ActionForm>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
