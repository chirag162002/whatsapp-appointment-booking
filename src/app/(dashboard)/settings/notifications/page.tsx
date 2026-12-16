import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveNotifications } from "@/features/inbox/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function NotificationsPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clinics")
    .select("remind_24h, remind_2h, cancel_cutoff_min")
    .eq("id", membership.clinic_id)
    .single();
  if (error) throw error;

  return (
    <div className="flex max-w-md flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Reminders</h1>
      <p className="text-sm text-muted-foreground">
        Reminders are not sent between 9 pm and 8 am. Each one is a paid WhatsApp message.
      </p>
      <ActionForm action={saveNotifications} submit="Save" className="surface flex flex-col gap-3 p-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remind24" defaultChecked={data.remind_24h} /> Remind a day before
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remind2" defaultChecked={data.remind_2h} /> Remind 2 hours before
        </label>
        <Field
          label="Patients may cancel or reschedule until this many minutes before"
          name="cutoff"
          type="number"
          min={0}
          max={2880}
          required
          defaultValue={data.cancel_cutoff_min}
        />
      </ActionForm>
    </div>
  );
}
