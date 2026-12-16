import { StaffPanel } from "@/features/staff/staff-panel";
import { requireMember } from "@/lib/auth";

export default async function StaffPage() {
  const { membership } = await requireMember(["owner"]);

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">Staff</h1>
      <StaffPanel clinicId={membership.clinic_id} />
    </>
  );
}
