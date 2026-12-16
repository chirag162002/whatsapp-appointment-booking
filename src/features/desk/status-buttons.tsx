import { ActionForm } from "@/components/action-form";
import type { Role } from "@/lib/auth";
import { todayIst } from "@/lib/time";
import { setStatus } from "./actions";
import type { Row, Status } from "./queries";

const NEXT: Partial<Record<Status, [Status, string][]>> = {
  booked: [
    ["checked_in", "Check in"],
    ["no_show", "No-show"],
  ],
  checked_in: [
    ["with_doctor", "Call in"],
    ["no_show", "Left"],
  ],
  with_doctor: [["completed", "Complete"]],
  no_show: [["checked_in", "Arrived late"]],
};

/** One-tap moves that make sense now. The database has the final say. */
export function StatusButtons({ row, role }: { row: Row; role: Role }) {
  const day = new Date(row.start_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const isToday = day === todayIst();
  const started = new Date(row.start_at) <= new Date();
  const moves = (NEXT[row.status] ?? []).filter(([to]) => {
    if (to === "no_show") return started;
    return to === "completed" || isToday;
  });
  // Doctors run their own queue but do not cancel.
  if (role !== "doctor" && (row.status === "booked" || row.status === "checked_in")) {
    moves.push(["cancelled", "Cancel"]);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {moves.map(([to, label]) => (
        <ActionForm
          key={to}
          action={setStatus}
          submit={label}
          variant={to === "cancelled" || to === "no_show" ? "outline" : "default"}
          className="flex flex-col gap-1"
        >
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="status" value={to} />
          {to === "cancelled" && (
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" required /> Sure?
            </label>
          )}
        </ActionForm>
      ))}
    </div>
  );
}
