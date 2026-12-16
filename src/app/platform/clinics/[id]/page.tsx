import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { setClinicStatus } from "@/features/clinics/actions";
import { StaffPanel } from "@/features/staff/staff-panel";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function ClinicPage({ params }: PageProps<"/platform/clinics/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: clinic, error } = await supabase
    .from("clinics")
    .select("id, name, status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!clinic) notFound();

  const suspended = clinic.status === "suspended";
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{clinic.name}</h1>
        <p className="text-sm text-muted-foreground">Status: {clinic.status}</p>
      </div>
      <ActionForm
        action={setClinicStatus}
        submit={suspended ? "Reactivate clinic" : "Suspend clinic"}
        variant={suspended ? "default" : "destructive"}
        className="flex flex-col items-start gap-2"
      >
        <input type="hidden" name="clinicId" value={clinic.id} />
        <input type="hidden" name="status" value={suspended ? "active" : "suspended"} />
      </ActionForm>
      <StaffPanel clinicId={clinic.id} />
    </div>
  );
}
