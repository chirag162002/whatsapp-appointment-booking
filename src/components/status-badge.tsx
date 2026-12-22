import { STATUS_LABELS, type Status } from "@/features/desk/status";

const TONE: Partial<Record<Status, string>> = {
  booked: "text-booked",
  checked_in: "text-checked-in",
  with_doctor: "text-with-doctor",
  completed: "text-completed",
  no_show: "text-no-show",
};

/** Always a dot and a word: colour alone says nothing to many people. */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-current/10 px-2.5 py-0.5 text-[13px] font-medium ${TONE[status] ?? "text-cancelled"}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </span>
  );
}
