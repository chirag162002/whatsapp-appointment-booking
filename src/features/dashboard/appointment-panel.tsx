"use client";

// No reason, notes or room here: none of them is stored.
import { Building2, CalendarDays, Clock, ExternalLink, MessageCircle, Phone, Stethoscope, Tag, Timer, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusButtons } from "@/features/desk/status-buttons";
import type { Role } from "@/lib/auth";
import { formatTime } from "@/lib/time";
import { dayParts } from "./format";
import { istDate, type Visit } from "./queries-shared";

function Line({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: string }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border py-2.5 text-[13px]">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <dt>{label}</dt>
      <dd className="ml-auto text-right font-medium">{children}</dd>
    </div>
  );
}

const icon = buttonVariants({ variant: "outline", size: "icon" });
const wideButton = `${buttonVariants({ variant: "outline" })} mt-2 h-11`;

export function AppointmentPanel({ visit, role, onClose }: { visit: Visit; role: Role; onClose: () => void }) {
  const { patients: patient } = visit;
  const phone = patient.contacts.phone;
  return (
    <div className="flex flex-col p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <CalendarDays aria-hidden className="size-5 text-primary" />
          Appointment
        </h2>
        <Button variant="ghost" size="icon" aria-label="Close appointment" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>

      <div className="mt-2">
        <StatusBadge status={visit.status} />
      </div>
      <p className="mt-3 flex items-center gap-2 text-[13px] font-semibold">
        <CalendarDays aria-hidden className="size-4 text-muted-foreground" />
        {dayParts(istDate(visit.start_at)).full}
      </p>
      <p className="mt-1 flex items-center gap-2 text-[13px]">
        <Clock aria-hidden className="size-4 text-muted-foreground" />
        {formatTime(visit.start_at)}
        {visit.token_no && `, token ${visit.token_no}`}
      </p>

      <div className="mt-3 flex items-center gap-3 border-y border-border py-3">
        <span className="grid size-16 shrink-0 place-items-center rounded-[12px] bg-blue-soft text-lg font-bold text-booked">
          {patient.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{patient.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {phone ?? "No phone number"}
            {patient.birth_year && `, born ${patient.birth_year}`}
          </p>
          <div className="mt-2 flex gap-2">
            {phone && (
              <a href={`tel:${phone}`} className={icon} aria-label={`Call ${patient.name}`}>
                <Phone aria-hidden className="size-4" />
              </a>
            )}
            {role !== "doctor" && (
              <Link href="/inbox" className={icon} aria-label="Open the inbox">
                <MessageCircle aria-hidden className="size-4" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <dl>
        <Line icon={Tag} label="Service">{visit.services.name_en}</Line>
        <Line icon={Building2} label="Branch">{visit.branches.name}</Line>
        <Line icon={Stethoscope} label="Doctor">{visit.doctors.display_name}</Line>
        {visit.delay_min > 0 && <Line icon={Timer} label="Running late">{`${visit.delay_min} min`}</Line>}
      </dl>

      <div className="mt-3 empty:hidden">
        <StatusButtons row={visit} role={role} />
      </div>
      <Link href={`/patients/${patient.id}`} className={`${buttonVariants()} mt-3 h-11`}>
        Open patient record
        <ExternalLink aria-hidden />
      </Link>
      <Link href={`/appointments/${visit.id}`} className={wideButton}>
        Appointment details
      </Link>
      {role !== "doctor" && visit.status === "booked" && (
        <Link href={`/book?reschedule=${visit.id}`} className={wideButton}>
          <CalendarDays aria-hidden />
          Reschedule
        </Link>
      )}
    </div>
  );
}
