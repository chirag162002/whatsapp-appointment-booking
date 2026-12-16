"use client";

import {
  Building2, CalendarDays, Clock, ExternalLink, FileText, MessageCircle, NotebookPen, Phone, Stethoscope, User, X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { dayParts, hourLabel } from "./format";
import type { Visit } from "./sample";

export type Role = "owner" | "doctor" | "receptionist";

function Line({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: string }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border py-2.5 text-[13px]">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <dt>{label}</dt>
      <dd className="ml-auto text-right font-medium">{children}</dd>
    </div>
  );
}

function Text({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: string }) {
  return (
    <div className="flex gap-2.5 border-b border-border py-2.5 text-[13px]">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <dt className="font-semibold">{label}</dt>
        <dd className="text-muted-foreground">{children}</dd>
      </div>
    </div>
  );
}

const icon = buttonVariants({ variant: "outline", size: "icon" });

export function AppointmentPanel({ visit, role, onClose }: { visit: Visit; role: Role; onClose: () => void }) {
  const initials = visit.name.split(" ").map((w) => w[0]).join("");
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

      <p className="mt-2 w-fit rounded-[8px] bg-[#dceafd] px-2.5 py-1 text-xs font-semibold text-[#0b3f94]">{visit.status}</p>
      <p className="mt-3 flex items-center gap-2 text-[13px] font-semibold">
        <CalendarDays aria-hidden className="size-4 text-muted-foreground" />
        {dayParts(visit.day).full}
      </p>
      <p className="mt-1 flex items-center gap-2 text-[13px]">
        <Clock aria-hidden className="size-4 text-muted-foreground" />
        {hourLabel(visit.hour)}, 30 minutes
      </p>

      <div className="mt-3 flex items-center gap-3 border-y border-border py-3">
        <span className="grid size-16 shrink-0 place-items-center rounded-[12px] bg-[#dceafd] text-lg font-bold text-[#0b3f94]">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-bold">{visit.name}</p>
          <p className="text-xs text-muted-foreground">
            {visit.code}, {visit.age} years, {visit.sex}
          </p>
          <div className="mt-2 flex gap-2">
            <a href={`tel:${visit.phone.replace(/ /g, "")}`} className={icon} aria-label={`Call ${visit.name}`}>
              <Phone aria-hidden className="size-4" />
            </a>
            <Link href="/inbox" className={icon} aria-label={`Message ${visit.name}`}>
              <MessageCircle aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      </div>

      <dl>
        <Line icon={Stethoscope} label="Visit type">{visit.type}</Line>
        <Line icon={Building2} label="Room">{visit.room}</Line>
        <Line icon={User} label="Doctor">{visit.doctor}</Line>
        <Text icon={FileText} label="Reason">{visit.reason}</Text>
        {role === "receptionist" ? (
          <Text icon={NotebookPen} label="Notes">Only the doctor and clinic owner can see notes.</Text>
        ) : (
          <Text icon={NotebookPen} label="Notes">{visit.note}</Text>
        )}
      </dl>

      <Link href="/patients" className={`${buttonVariants()} mt-4 h-11`}>
        Open patient record
        <ExternalLink aria-hidden />
      </Link>
      <Link href="/book" className={`${buttonVariants({ variant: "outline" })} mt-2 h-11 !border-[#b3c4e6]`}>
        <CalendarDays aria-hidden />
        Reschedule
      </Link>
    </div>
  );
}
