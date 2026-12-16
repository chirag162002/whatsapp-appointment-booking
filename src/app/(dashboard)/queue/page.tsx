import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { announceDelay } from "@/features/desk/actions";
import { Filters } from "@/features/desk/filters";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { listAppointments, listResources, STATUS_LABELS } from "@/features/desk/queries";
import { StatusButtons } from "@/features/desk/status-buttons";
import { requireMember } from "@/lib/auth";
import { formatTime, istDay, todayIst } from "@/lib/time";

const COLUMNS = ["booked", "checked_in", "with_doctor", "completed", "no_show"] as const;

export default async function QueuePage({ searchParams }: PageProps<"/queue">) {
  const { membership } = await requireMember();
  const params = await searchParams;
  const clinicId = membership.clinic_id;
  const { doctors, branches } = await listResources(clinicId);
  const doctor = doctors.find((d) => d.id === params.doctor);
  const branch = branches.find((b) => b.id === params.branch);
  const rows = await listAppointments({
    clinicId,
    ...istDay(todayIst()),
    doctorId: doctor?.id,
    branchId: branch?.id,
  });
  const delayBranch = branch?.id ?? doctor?.doctor_branches[0]?.branch_id;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Queue</h1>
      <LiveRefresh clinicId={clinicId} />
      <Filters
        doctors={doctors.map((d) => ({ id: d.id, name: d.display_name }))}
        branches={branches}
        doctorId={doctor?.id}
        branchId={branch?.id}
      />
      {doctor && delayBranch && (
        <ActionForm
          key={`${doctor.id}${delayBranch}`}
          action={announceDelay}
          submit="Save delay"
          variant="outline"
          className="flex flex-wrap items-end gap-2"
        >
          <input type="hidden" name="doctorId" value={doctor.id} />
          <input type="hidden" name="branchId" value={delayBranch} />
          <Field
            label={`${doctor.display_name} running late (minutes)`}
            name="minutes"
            type="number"
            min={0}
            max={240}
            defaultValue={rows.find((r) => r.branch_id === delayBranch)?.delay_min ?? 0}
          />
        </ActionForm>
      )}
      <div className="grid gap-4 lg:grid-cols-5">
        {COLUMNS.map((status) => {
          const column = rows.filter((r) => r.status === status);
          return (
            <section key={status} aria-label={STATUS_LABELS[status]}>
              <h2 className="mb-2 text-base font-bold">
                {STATUS_LABELS[status]} ({column.length})
              </h2>
              <ul className="flex flex-col gap-2">
                {column.map((r) => (
                  <li key={r.id} className="surface flex flex-col gap-2 p-3 text-sm">
                    <div>
                      <Link href={`/appointments/${r.id}`} className="font-medium underline">
                        {r.patients.name}
                      </Link>
                      <p className="text-muted-foreground">
                        {r.mode === "token" ? `Token ${r.token_no}` : formatTime(r.start_at)} ·{" "}
                        {r.doctors.display_name}
                        {r.delay_min > 0 && ` · ${r.delay_min} min late`}
                      </p>
                    </div>
                    <StatusButtons row={r} role={membership.role} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
