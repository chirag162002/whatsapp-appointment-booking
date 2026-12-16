import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function Field({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <Label className="flex flex-col items-stretch gap-1.5">
      {label}
      <Input {...props} />
    </Label>
  );
}

export function RoleSelect({ defaultValue }: { defaultValue?: string }) {
  return (
    // A native select works best on phones.
    <select
      name="role"
      aria-label="Role"
      defaultValue={defaultValue ?? "receptionist"}
      className="h-9 rounded-md border bg-background px-2 text-sm"
    >
      <option value="owner">Owner</option>
      <option value="receptionist">Receptionist</option>
      <option value="doctor">Doctor</option>
    </select>
  );
}
