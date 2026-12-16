import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LiveRefresh } from "@/features/desk/live-refresh";
import { APPOINTMENT_FIELDS, STATUS_LABELS, type Row } from "@/features/desk/queries";
import { StatusButtons } from "@/features/desk/status-buttons";
import { PaymentPanel } from "@/features/payments/panel";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";
import { formatDateTime } from "@/lib/time";

export default async function AppointmentPage({
  params,
  searchParams,
}: PageProps<"/appointments/[id]">) {
  const { membership } = await requireMember();
  const id = z.uuid().safeParse((await params).id).data;
  if (!id) notFound();
  const justBooked = (await searchParams).new === "1";
  const supabase = await createClient();

  const [found, events] = await Promise.all([
    supabase
      .from("appointments")
      .select(`${APPOINTMENT_FIELDS}, fee_paise, confirmed_at`)
      .eq("id", id)
      .eq("clinic_id", membership.clinic_id)
      .maybeSingle(),
    supabase.from("appointment_events").select("id, to_status, at").eq("appointment_id", id).order("id"),
  ]);
  if (found.error) throw found.error;
  if (events.error) throw events.error;
  const a = found.data as unknown as (Row & { fee_paise: number; confirmed_at: string | null }) | null;
  if (!a) notFound();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Appointment</h1>
      {justBooked && (
        <p role="alert" className="rounded-md bg-muted px-3 py-2 text-sm">
          Booked.
        </p>
      )}
      <LiveRefresh clinicId={membership.clinic_id} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Patient</dt>
        <dd>
          <Link href={`/patients/${a.patients.id}`} className="underline">
            {a.patients.name}
          </Link>
        </dd>
        <dt className="text-muted-foreground">When</dt>
        <dd>{formatDateTime(a.start_at)}</dd>
        {a.token_no && (
          <>
            <dt className="text-muted-foreground">Token</dt>
            <dd>{a.token_no}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Doctor</dt>
        <dd>{a.doctors.display_name}</dd>
        <dt className="text-muted-foreground">Branch</dt>
        <dd>{a.branches.name}</dd>
        <dt className="text-muted-foreground">Service</dt>
        <dd>
          {a.services.name_en}, {formatRupees(a.fee_paise)}
        </dd>
        <dt className="text-muted-foreground">Status</dt>
        <dd>
          {STATUS_LABELS[a.status]}
          {a.confirmed_at && " · confirmed by patient"}
        </dd>
      </dl>
      <StatusButtons row={a} role={membership.role} />
      {a.status === "booked" && membership.role !== "doctor" && (
        <Link href={`/book?reschedule=${a.id}`} className="text-sm underline">
          Reschedule
        </Link>
      )}
      {membership.role !== "doctor" && (
        <PaymentPanel appointmentId={a.id} feePaise={a.fee_paise} status={a.status} membership={membership} />
      )}
      <section>
        <h2 className="mb-2 text-base font-bold">History</h2>
        <ul className="text-sm text-muted-foreground">
          {events.data.map((e) => (
            <li key={e.id}>
              {formatDateTime(e.at)}: {STATUS_LABELS[e.to_status]}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
