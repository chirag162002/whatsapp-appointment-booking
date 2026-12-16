import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export const selectClass = "h-9 max-w-full rounded-md border bg-background px-2 text-sm";

type Option = { id: string; name: string };
type Props = {
  doctors: Option[];
  branches: Option[];
  doctorId?: string;
  branchId?: string;
  children?: ReactNode;
};

/** A plain GET form, so the chosen view can be bookmarked. */
export function Filters({ doctors, branches, doctorId, branchId, children }: Props) {
  return (
    <form key={`${doctorId}${branchId}`} className="flex flex-wrap items-center gap-2">
      {children}
      <select name="doctor" aria-label="Doctor" defaultValue={doctorId} className={selectClass}>
        <option value="">All doctors</option>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <select name="branch" aria-label="Branch" defaultValue={branchId} className={selectClass}>
        <option value="">All branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline">
        Show
      </Button>
    </form>
  );
}
