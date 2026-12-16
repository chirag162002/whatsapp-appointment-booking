import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { addSitting, addTimeOff, removeSitting, removeTimeOff } from "@/features/setup/actions";
import { SlotPreview } from "@/features/setup/slot-preview";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatDateTime, todayIst, WEEKDAYS } from "@/lib/time";

const selectClass = "h-9 rounded-md border bg-field px-2 text-sm";

export default async function SchedulesPage({
  searchParams,
}: PageProps<"/settings/schedules">) {
  const { membership } = await requireMember(["owner"]);
  const params = await searchParams;
  const supabase = await createClient();
  const clinic = membership.clinic_id;

  const doctors = await supabase
    .from("doctors")
    .select("id, display_name, doctor_branches(branches(id, name))")
    .eq("clinic_id", clinic)
    .eq("active", true)
    .order("display_name");
  if (doctors.error) throw doctors.error;
  const doctor = doctors.data.find((d) => d.id === params.doctor) ?? doctors.data[0];
  if (!doctor) {
    return (
      <p>
        Add a <Link className="underline" href="/settings/doctors">doctor</Link> first.
      </p>
    );
  }
  const branches = doctor.doctor_branches.map((l) => l.branches);

  const [hours, off] = await Promise.all([
    supabase
      .from("schedules")
      .select("*, branches(name)")
      .eq("doctor_id", doctor.id)
      .order("weekday")
      .order("start_time"),
    // This doctor's leave and every holiday that has not ended.
    supabase
      .from("time_off")
      .select("*, branches(name)")
      .eq("clinic_id", clinic)
      .or(`doctor_id.is.null,doctor_id.eq.${doctor.id}`)
      .gte("ends_at", new Date().toISOString())
      .order("starts_at"),
  ]);
  if (hours.error) throw hours.error;
  if (off.error) throw off.error;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight">Schedules</h1>
      <form className="flex gap-2">
        <select
          key={doctor.id}
          name="doctor"
          aria-label="Doctor"
          defaultValue={doctor.id}
          className={selectClass}
        >
          {doctors.data.map((d) => (
            <option key={d.id} value={d.id}>
              {d.display_name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>

      <section>
        <h2 className="mb-2 text-base font-bold">Weekly hours</h2>
        {hours.data.length === 0 && <p className="text-sm">No hours yet.</p>}
        <ul className="divide-y text-sm">
          {hours.data.map((h) => (
            <li key={h.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
              <span>
                <strong>{WEEKDAYS[h.weekday]}</strong> {h.start_time.slice(0, 5)}–
                {h.end_time.slice(0, 5)}, {h.branches.name}.{" "}
                {h.mode === "slot"
                  ? `${h.slot_min} min slots, ${h.buffer_min} min buffer, ${h.capacity} per slot`
                  : `Token queue, up to ${h.max_tokens}`}
              </span>
              <ActionForm
                action={removeSitting}
                submit="Remove"
                variant="outline"
                className="flex flex-col items-end gap-1"
              >
                <input type="hidden" name="id" value={h.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="surface p-4">
        <h2 className="mb-2 text-base font-bold">Add hours</h2>
        <p className="mb-3 text-sm text-muted-foreground">
          For a lunch break, add the morning and the afternoon separately.
        </p>
        <ActionForm key={doctor.id} action={addSitting} submit="Add hours">
          <input type="hidden" name="doctorId" value={doctor.id} />
          <select name="branchId" aria-label="Branch" className={selectClass}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <fieldset className="flex flex-wrap gap-3 text-sm">
            <legend className="mb-1 font-medium">Days</legend>
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <label key={day} className="flex items-center gap-1">
                <input type="checkbox" name="weekday" value={day} />
                {WEEKDAYS[day]!.slice(0, 3)}
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start" name="start" type="time" defaultValue="09:00" required />
            <Field label="End" name="end" type="time" defaultValue="13:00" required />
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Booking type
            <select name="mode" className={selectClass}>
              <option value="slot">Time slots</option>
              <option value="token">Daily token queue</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Slot minutes" name="slotMin" type="number" defaultValue={15} />
            <Field label="Buffer minutes" name="bufferMin" type="number" defaultValue={0} />
            <Field label="Patients per slot" name="capacity" type="number" defaultValue={1} />
            <Field label="Max tokens" name="maxTokens" type="number" defaultValue={40} />
          </div>
          <p className="text-xs text-muted-foreground">
            Slot settings apply to time slots; max tokens applies to the queue.
          </p>
        </ActionForm>
      </section>

      <section className="surface p-4">
        <h2 className="mb-2 text-base font-bold">Leave and holidays</h2>
        {off.data.length === 0 && <p className="mb-3 text-sm">None coming up.</p>}
        <ul className="mb-3 divide-y text-sm">
          {off.data.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start justify-between gap-2 py-2">
              <span>
                {t.doctor_id ? "Leave" : "Holiday"}: {formatDateTime(t.starts_at)} to{" "}
                {formatDateTime(t.ends_at)}, {t.branches?.name ?? "all branches"}
                {t.note && ` (${t.note})`}
              </span>
              <ActionForm action={removeTimeOff} submit="Remove" variant="outline">
                <input type="hidden" name="id" value={t.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
        <ActionForm key={doctor.id} action={addTimeOff} submit="Add time off" reset>
          <select name="doctorId" aria-label="Who is away" className={selectClass}>
            <option value={doctor.id}>{doctor.display_name} (leave)</option>
            <option value="">Everyone (holiday)</option>
          </select>
          <select name="branchId" aria-label="Where" className={selectClass}>
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First day" name="fromDate" type="date" min={todayIst()} required />
            <Field label="Last day" name="toDate" type="date" min={todayIst()} required />
            <Field label="From time (optional)" name="fromTime" type="time" />
            <Field label="Until time (optional)" name="toTime" type="time" />
          </div>
          <Field label="Note" name="note" />
        </ActionForm>
      </section>

      <SlotPreview
        doctorId={doctor.id}
        branches={branches}
        branchId={String(params.branch ?? "")}
        date={String(params.date ?? "")}
      />
    </div>
  );
}
