import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { setClinicStatus } from "@/features/clinics/actions";
import { ClinicPanel } from "@/features/platform/clinic-panel";
import { StaffPanel } from "@/features/staff/staff-panel";
import { requirePlatformAdmin } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function ClinicPage({
  params,
  searchParams,
}: PageProps<"/platform/clinics/[id]">) {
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
  const connected = (await searchParams).whatsapp === "connected";
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{clinic.name}</h1>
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
      <ClinicPanel clinicId={clinic.id} />
      {connected && (
        <p role="status" className="text-sm">
          WhatsApp connected. The clinic owner can see the number and templates under WhatsApp.
        </p>
      )}
      <details className="surface p-4">
        <summary className="cursor-pointer font-medium">Connect WhatsApp by hand</summary>
        <p className="my-2 text-sm text-muted-foreground">
          For testing on our own Meta account, before app review. The token is encrypted and never
          shown again.
        </p>
        <form action="/api/whatsapp/signup" method="post" className="flex flex-col gap-3">
          <input type="hidden" name="clinicId" value={clinic.id} />
          <Field label="WhatsApp Business account ID" name="wabaId" required />
          <Field label="Phone number ID" name="phoneNumberId" required />
          <Field label="Access token" name="token" type="password" autoComplete="off" required />
          <Button type="submit">Connect</Button>
        </form>
      </details>
    </div>
  );
}
