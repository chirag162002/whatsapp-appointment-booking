"use client";

// The calendar and the panel for whichever appointment is selected.
import { Dialog } from "@base-ui/react/dialog";
import { useState, useSyncExternalStore } from "react";
import type { Role } from "@/lib/auth";
import { AppointmentPanel } from "./appointment-panel";
import { Calendar } from "./calendar";
import type { View, Visit } from "./queries-shared";

function useMedia(query: string, server: boolean) {
  return useSyncExternalStore(
    (change) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", change);
      return () => media.removeEventListener("change", change);
    },
    () => window.matchMedia(query).matches,
    () => server,
  );
}

type Props = { view: View | null; date: string; today: string; visits: Visit[]; days: Record<View, string[]>; role: Role };

export function DashboardCalendar({ view: chosen, date, today, visits, days, role }: Props) {
  const wide = useMedia("(min-width: 75rem)", true);
  const phone = useMedia("(max-width: 767px)", false);
  const [picked, setPicked] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const view = chosen ?? (phone ? "day" : "week");
  // Kept by id, so a live reload shows the new status.
  const visit = visits.find((v) => v.id === picked) ?? null;

  const panel = visit && (
    <AppointmentPanel visit={visit} role={role} onClose={() => (wide ? setPicked(null) : setDrawer(false))} />
  );

  return (
    <div className={`grid gap-4 ${wide && visit ? "grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
      <Calendar
        view={view}
        date={date}
        days={days[view]}
        visits={visits}
        today={today}
        canBook={role !== "doctor"}
        selected={picked}
        onPick={(v) => {
          setPicked(v.id);
          setDrawer(true);
        }}
      />
      {wide && visit && (
        <aside aria-label="Selected appointment" className="surface self-start">
          {panel}
        </aside>
      )}
      <Dialog.Root open={!wide && drawer && !!visit} onOpenChange={setDrawer}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-30 bg-[#0b2554]/35" />
          <Dialog.Popup className="surface-overlay fixed inset-y-0 right-0 z-40 w-[min(22rem,100vw)] overflow-y-auto outline-none data-open:animate-in data-open:slide-in-from-right">
            <Dialog.Title className="sr-only">Selected appointment</Dialog.Title>
            {panel}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
