"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { OfflineBanner } from "@/components/offline-banner";
import { PatientSearch } from "@/components/patient-search";
import { Button } from "@/components/ui/button";
import { AppointmentPanel, type Role } from "./appointment-panel";
import { Calendar, type View } from "./calendar";
import { PatientList, RevenueTrend, Rooms } from "./lower";
import { Banner, Stats } from "./overview";
import { TODAY, USER, VISITS, type Visit } from "./sample";
import { Shell } from "./shell";

export type State = "ready" | "loading" | "empty" | "error" | "noaccess";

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

async function findSample(text: string) {
  const q = text.toLowerCase().replace(/\s/g, "");
  return VISITS.filter((v) => `${v.name}${v.phone}`.toLowerCase().replace(/\s/g, "").includes(q))
    .slice(0, 8)
    .map((v) => ({ id: v.id, name: v.name, phone: v.phone }));
}

const FIRST = VISITS.find((v) => v.day === TODAY)!;

function Skeleton() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Loading</span>
      {["h-32", "h-28", "h-96", "h-64"].map((h) => (
        <div key={h} className={`glass animate-pulse ${h}`} />
      ))}
    </div>
  );
}

function Message({ title, text, retry }: { title: string; text: string; retry?: boolean }) {
  const router = useRouter();
  return (
    <div className="glass flex flex-col items-center gap-3 px-6 py-16 text-center">
      <h1 className="text-lg font-bold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
      {retry && <Button onClick={() => router.push("/dev/dashboard")}>Retry</Button>}
    </div>
  );
}

export function Dashboard({ state, role }: { state: State; role: Role }) {
  const wide = useMedia("(min-width: 75rem)", true);
  const phone = useMedia("(max-width: 767px)", false);
  const [visit, setVisit] = useState<Visit | null>(FIRST);
  const [drawer, setDrawer] = useState(false);
  const [chosenView, setView] = useState<View | null>(null);
  const [cursor, setCursor] = useState(TODAY);
  const view = chosenView ?? (phone ? "Day" : "Week");
  const empty = state === "empty";
  const money = role !== "doctor";

  function pick(next: Visit) {
    setVisit(next);
    setCursor(next.day);
    setDrawer(true);
  }

  const search = (
    <PatientSearch
      find={findSample}
      onPick={(hit) => pick(VISITS.find((v) => v.id === hit.id)!)}
      label="Search patients"
    />
  );
  const inline = wide && visit && !empty;
  const panel = visit && (
    <AppointmentPanel
      visit={visit}
      role={role}
      onClose={() => (wide ? setVisit(null) : setDrawer(false))}
    />
  );

  return (
    <Shell search={search}>
      <OfflineBanner />
      <main className="mx-auto flex max-w-[1500px] flex-col gap-3 p-3 wide:gap-4 wide:p-5">
        {state === "loading" && <Skeleton />}
        {state === "error" && <Message title="The dashboard did not load" text="Appointments could not be read. Check the connection." retry />}
        {state === "noaccess" && <Message title="No permission" text="Ask your clinic owner." />}
        {(state === "ready" || empty) && (
          <>
            <Banner name={USER.name} />
            <Stats money={money} empty={empty} />
            <div className={`grid gap-4 ${inline ? "grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
              <Calendar
                view={view}
                setView={setView}
                cursor={cursor}
                setCursor={setCursor}
                selected={visit?.id ?? null}
                onPick={pick}
                empty={empty}
              />
              {inline && (
                <aside aria-label="Selected appointment" className="glass">
                  {panel}
                </aside>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2 wide:grid-cols-3">
              <PatientList empty={empty} />
              <RevenueTrend allowed={money} empty={empty} />
              <Rooms />
            </div>
          </>
        )}
      </main>
      <Dialog.Root open={!wide && drawer && !!visit} onOpenChange={setDrawer}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-30 bg-[#0b2554]/35" />
          <Dialog.Popup className="glass-overlay fixed inset-y-0 right-0 z-40 w-[min(22rem,100vw)] overflow-y-auto outline-none data-open:animate-in data-open:slide-in-from-right">
            <Dialog.Title className="sr-only">Selected appointment</Dialog.Title>
            {panel}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </Shell>
  );
}
