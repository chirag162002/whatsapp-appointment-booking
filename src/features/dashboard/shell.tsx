"use client";

// Navy sidebar (icons only under 1200px), top bar, and bottom navigation on phones.
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  BarChart3, Bell, Building2, CalendarDays, CalendarPlus, ChevronDown, CreditCard, Home, ImageIcon,
  MoreHorizontal, Settings, Stethoscope, Target, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { CLINICS, USER } from "./sample";

export const PRODUCT = "Clinic bookings";

type Item = { label: string; href: string; icon: LucideIcon; more?: [string, string][] };
const ITEMS: Item[] = [
  { label: "Dashboard", href: "/dev/dashboard", icon: Home },
  { label: "Appointments", href: "/calendar", icon: CalendarDays },
  { label: "Patients", href: "/patients", icon: Users },
  { label: "CRM", href: "/follow-ups", icon: Target },
  { label: "Billing", href: "/payments", icon: CreditCard },
  {
    label: "Clinical",
    href: "/settings/doctors",
    icon: Stethoscope,
    more: [["Doctors", "/settings/doctors"], ["Services", "/settings/services"], ["Schedules", "/settings/schedules"]],
  },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings/branches", icon: Settings },
];

const link =
  "flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-base transition-colors duration-150 hover:bg-white/12";

function NavLink({ item, compact }: { item: Item; compact?: boolean }) {
  const Icon = item.icon;
  const active = item.label === "Dashboard";
  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={active ? "page" : undefined}
      className={`${link} ${active ? "bg-[#0b5cd5] font-semibold hover:bg-[#0b5cd5]" : "text-white/85"} ${
        compact ? "max-wide:justify-center max-wide:px-0" : ""
      }`}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <span className={compact ? "max-wide:sr-only" : ""}>{item.label}</span>
    </Link>
  );
}

export function Placeholder({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 text-center text-xs ${className}`}>
      <ImageIcon aria-hidden className="size-6 opacity-70" />
      {label}
    </div>
  );
}

function Sidebar() {
  return (
    <aside className="glass-navy sticky top-0 flex h-screen flex-col gap-4 p-3 max-md:hidden">
      <p className="flex h-12 items-center gap-2.5 px-1 text-base font-bold max-wide:justify-center">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#0b5cd5]">
          <CalendarPlus aria-hidden className="size-5" />
        </span>
        <span className="max-wide:sr-only">{PRODUCT}</span>
      </p>
      <nav aria-label="Main" className="flex min-h-0 flex-col gap-1 overflow-y-auto">
        {ITEMS.map((item) =>
          item.more ? (
            <div key={item.label}>
              <details className="group max-wide:hidden">
                <summary className={`${link} cursor-pointer list-none text-white/85`}>
                  <item.icon aria-hidden className="size-5" />
                  {item.label}
                  <ChevronDown aria-hidden className="ml-auto size-4 group-open:rotate-180" />
                </summary>
                <div className="ml-8 flex flex-col">
                  {item.more.map(([label, href]) => (
                    <Link key={href} href={href} className={`${link} text-sm text-white/80`}>
                      {label}
                    </Link>
                  ))}
                </div>
              </details>
              <div className="wide:hidden">
                <NavLink item={item} compact />
              </div>
            </div>
          ) : (
            <NavLink key={item.label} item={item} compact />
          ),
        )}
      </nav>
      <div className="relative mt-auto h-60 shrink-0 overflow-hidden rounded-[14px] bg-linear-to-b from-[#1b4a94] to-[#0b2554] max-wide:hidden [@media(max-height:820px)]:hidden">
        <Placeholder label="Photo to add: our own or a licensed one" className="h-40 px-6 text-white/80" />
        <p className="absolute inset-x-4 bottom-4 text-lg leading-snug font-semibold">
          Run a more connected clinic
          <span aria-hidden className="mt-2 block h-1 w-10 rounded-full bg-[#4f9bff]" />
        </p>
      </div>
    </aside>
  );
}

const trigger =
  "flex h-11 items-center gap-2 rounded-[10px] px-2 sm:px-3 text-sm font-medium transition-colors hover:bg-muted";

function Dropdown({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} className={trigger}>
        {button}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-40">
          <Menu.Popup className="glass-overlay min-w-56 rounded-[12px] p-1.5 text-sm outline-none">{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

const Item = ({ children }: { children: ReactNode }) => (
  <Menu.Item className="flex min-h-10 cursor-pointer items-center rounded-[8px] px-3 outline-none data-highlighted:bg-muted">
    {children}
  </Menu.Item>
);

function TopBar({ search }: { search: ReactNode }) {
  return (
    <header className="glass sticky top-0 z-20 flex h-[72px] items-center gap-1 !rounded-none px-2 sm:gap-3 sm:px-4 wide:px-6">
      <div className="shrink-0">
        <Dropdown
          label="Switch clinic"
          button={
            <span className="flex items-center gap-2 text-foreground">
              <Building2 aria-hidden className="size-5 text-primary" />
              <span className="max-lg:sr-only">{CLINICS[0]}</span>
              <ChevronDown aria-hidden className="size-4 max-sm:hidden" />
            </span>
          }
        >
          {CLINICS.map((c) => (
            <Item key={c}>{c}</Item>
          ))}
        </Dropdown>
      </div>
      <div className="flex min-w-0 flex-1 justify-center">{search}</div>
      <Dropdown
        label="Notifications, 2 new"
        button={
          <span className="relative">
            <Bell aria-hidden className="size-5" />
            <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-[#0b5cd5]" />
          </span>
        }
      >
        <Item>Farida Shaikh asked for staff</Item>
        <Item>1 WhatsApp message failed</Item>
      </Dropdown>
      <Dropdown
        label="Your account"
        button={
          <>
            <span className="grid size-9 place-items-center rounded-full bg-[#0b2554] text-xs font-semibold text-white">
              {USER.initials}
            </span>
            <span className="max-lg:hidden">{USER.name}</span>
            <ChevronDown aria-hidden className="size-4 max-lg:hidden" />
          </>
        }
      >
        <Item>Two-step sign-in</Item>
        <Item>Sign out</Item>
      </Dropdown>
    </header>
  );
}

const PHONE = ["Dashboard", "Appointments", "Patients", "Billing"];

function BottomNav() {
  const tab = "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] text-white/85";
  return (
    <nav aria-label="Main" className="glass-navy fixed inset-x-0 bottom-0 z-20 flex md:hidden">
      {ITEMS.filter((i) => PHONE.includes(i.label)).map((i) => (
        <Link
          key={i.label}
          href={i.href}
          aria-current={i.label === "Dashboard" ? "page" : undefined}
          className={`${tab} aria-[current]:bg-[#0b5cd5] aria-[current]:font-semibold aria-[current]:text-white`}
        >
          <i.icon aria-hidden className="size-5" />
          {i.label}
        </Link>
      ))}
      <Dialog.Root>
        <Dialog.Trigger className={tab}>
          <MoreHorizontal aria-hidden className="size-5" />
          More
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-30 bg-[#0b2554]/40" />
          <Dialog.Popup className="glass-navy fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-[14px] p-3 outline-none">
            <Dialog.Title className="sr-only">More pages</Dialog.Title>
            {ITEMS.filter((i) => !PHONE.includes(i.label)).map((i) => (
              <NavLink key={i.label} item={i} />
            ))}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </nav>
  );
}

export function Shell({ search, children }: { search: ReactNode; children: ReactNode }) {
  return (
    <div data-theme="clinic" className="min-h-screen md:grid md:grid-cols-[76px_minmax(0,1fr)] wide:grid-cols-[240px_minmax(0,1fr)]">
      <Sidebar />
      <div className="min-w-0 max-md:pb-16">
        <TopBar search={search} />
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
