// Colours, type and components on one page, for review. Not in production.
import { CalendarPlus, Search, UserPlus } from "lucide-react";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/status-badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, Panel } from "@/features/desk/today";

const COLOURS = [
  ["background", "bg-background"],
  ["surface surface", "surface"],
  ["foreground", "bg-foreground"],
  ["muted text", "bg-muted-foreground"],
  ["primary", "bg-primary"],
  ["destructive", "bg-destructive"],
  ["booked", "bg-booked"],
  ["checked in", "bg-checked-in"],
  ["with doctor", "bg-with-doctor"],
  ["completed", "bg-completed"],
  ["cancelled", "bg-cancelled"],
  ["no-show", "bg-no-show"],
];

export default function DesignPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Design system</h1>
        <ThemeToggle />
      </div>

      <Panel title="Colour">
        <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          {COLOURS.map(([name, fill]) => (
            <li key={name} className="flex flex-col gap-1 text-[13px]">
              <span className={`h-12 rounded-md border ${fill}`} />
              {name}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Type">
        <div className="flex flex-col gap-2 p-4">
          <p className="text-2xl font-bold tracking-tight">Page title, 20px</p>
          <p className="text-sm font-semibold">Section title, 14px</p>
          <p className="text-sm">Body 14px: Priya Sharma, 10:30 am, token 12, ₹500.00</p>
          <p className="text-[13px] text-muted-foreground">Secondary 13px: Dr Meera Iyer · Consultation</p>
          <p lang="hi" className="text-sm">
            हिन्दी: आपका अपॉइंटमेंट आज सुबह 10:30 बजे है।
          </p>
        </div>
      </Panel>

      <Panel title="Status">
        <div className="flex flex-wrap gap-2 p-4">
          {(["booked", "checked_in", "with_doctor", "completed", "cancelled", "no_show"] as const).map((s) => (
            <StatusBadge key={s} status={s} />
          ))}
        </div>
      </Panel>

      <Panel title="Buttons">
        <div className="flex flex-wrap gap-2 p-4">
          <Button>
            <UserPlus aria-hidden />
            Walk-in
          </Button>
          <Button variant="outline">
            <CalendarPlus aria-hidden />
            Book
          </Button>
          <Button variant="ghost">
            <Search aria-hidden />
            Search
          </Button>
          <Button variant="destructive">Cancel appointment</Button>
          <Button disabled>Please wait…</Button>
        </div>
      </Panel>

      <Panel title="Fields">
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <Label className="flex flex-col items-stretch gap-1.5">
            Patient name
            <Input placeholder="Priya Sharma" />
          </Label>
          <Label className="flex flex-col items-stretch gap-1.5">
            Mobile number
            <Input aria-invalid defaultValue="98765" aria-describedby="phone-error" />
            <span id="phone-error" className="font-normal text-destructive">
              Enter all 10 digits.
            </span>
          </Label>
        </div>
      </Panel>

      <Panel title="States">
        <Empty>Empty: no one is waiting.</Empty>
        <div className="flex flex-col gap-2 border-t p-4">
          <div aria-label="Loading example" className="h-9 animate-pulse rounded-md bg-muted" />
        </div>
        <p className="border-t px-4 py-3 text-sm text-destructive">Error: could not load the list. Try again.</p>
        <p className="border-t px-4 py-3 text-sm text-checked-in">Offline: what you see may be old.</p>
        <p className="border-t px-4 py-3 text-sm">No permission: ask your clinic owner.</p>
      </Panel>

      <div className="surface-overlay flex items-center justify-between gap-3 self-center rounded-lg py-2 pr-2 pl-4 text-sm">
        <span>Priya Sharma: Checked in</span>
        <Button variant="outline">Undo</Button>
      </div>
    </main>
  );
}
