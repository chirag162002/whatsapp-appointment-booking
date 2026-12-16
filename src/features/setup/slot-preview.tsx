import { z } from "zod";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/db/server";
import { todayIst } from "@/lib/time";

type Props = {
  doctorId: string;
  branches: { id: string; name: string }[];
  branchId: string;
  date: string;
};

const clock = (value: string) =>
  new Date(value).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Shows exactly what the booking engine would offer on a date. */
export async function SlotPreview({ doctorId, branches, branchId, date }: Props) {
  const branch = branches.find((b) => b.id === branchId) ?? branches[0];
  const day = z.iso.date().safeParse(date).success ? date : todayIst();
  if (!branch) return null;

  const supabase = await createClient();
  const { data: slots, error } = await supabase.rpc("available_slots", {
    p_doctor: doctorId,
    p_branch: branch.id,
    p_date: day,
  });
  if (error) throw error;

  return (
    <section className="rounded-lg border p-4">
      <h2 className="mb-3 font-medium">Check a date</h2>
      <form key={`${doctorId}${branch.id}${day}`} className="mb-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="doctor" value={doctorId} />
        <select
          name="branch"
          aria-label="Branch to check"
          defaultValue={branch.id}
          className="h-9 rounded-md border bg-background px-2 text-sm"
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <Field label="Date" name="date" type="date" defaultValue={day} />
        <Button type="submit" variant="outline">
          Show slots
        </Button>
      </form>
      {slots.length === 0 && <p className="text-sm">Nothing on this date.</p>}
      <ul aria-label="Slots" className="flex flex-wrap gap-2 text-sm">
        {slots.map((slot) => (
          <li key={slot.start_at} className="rounded-md border px-2 py-1">
            {slot.mode === "slot"
              ? `${clock(slot.start_at)} · ${slot.free} free`
              : `Queue ${clock(slot.start_at)}–${clock(slot.end_at)} · ${slot.free} tokens left`}
          </li>
        ))}
      </ul>
    </section>
  );
}
