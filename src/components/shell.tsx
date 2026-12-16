"use client";

// Navy sidebar (icons only under 1200px), top bar, and bottom navigation on phones.
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  Activity, BarChart3, Bell, Building2, CalendarDays, CalendarPlus, ChevronDown, CreditCard, Home, ImageIcon,
  KeyRound, MoreHorizontal, Settings, Stethoscope, Target, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export const PRODUCT = "Clinic bookings";

const ICONS: Record<string, LucideIcon> = {
  Dashboard: Home,
  Appointments: CalendarDays,
  Patients: Users,
  CRM: Target,
  Billing: CreditCard,
  Clinical: Stethoscope,
  Reports: BarChart3,
  Settings,
  Clinics: Building2,
  Usage: BarChart3,
  Health: Activity,
  "Two-step sign-in": KeyRound,
};

/** A page, or a group of pages under one heading. */
export type NavItem = { label: string; href: string; more?: [label: string, href: string][] };
type Choice = { id: string; name: string };

type Props = {
  items: NavItem[];
  search?: ReactNode;
  account: string;
  signOut: () => Promise<void>;
  clinic?: { current: Choice; all: Choice[]; switchTo: (form: FormData) => Promise<void> };
  notices?: { label: string; href: string }[];
  children: ReactNode;
};

const link =
  "flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-base transition-colors duration-150 hover:bg-white/12";
const on = "bg-[#0b5cd5] font-semibold hover:bg-[#0b5cd5]";

const isHere = (path: string, href: string) =>
  href === "/" || href === "/platform" ? path === href : path === href || path.startsWith(`${href}/`);
const holds = (path: string, item: NavItem) => (item.more ?? [["", item.href]]).some(([, href]) => isHere(path, href!));

function NavLink({ item, compact, onGo }: { item: NavItem; compact?: boolean; onGo?: () => void }) {
  const path = usePathname();
  const Icon = ICONS[item.label] ?? Home;
  const active = holds(path, item);
  return (
    <Link
      href={item.href}
      onClick={onGo}
      title={item.label}
      aria-current={active ? "page" : undefined}
      className={`${link} ${active ? on : "text-white/85"} ${compact ? "max-wide:justify-center max-wide:px-0" : ""}`}
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <span className={compact ? "max-wide:sr-only" : ""}>{item.label}</span>
    </Link>
  );
}

function Group({ item, onGo }: { item: NavItem; onGo?: () => void }) {
  const path = usePathname();
  const [open, setOpen] = useState(holds(path, item));
  const Icon = ICONS[item.label] ?? Home;
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group">
      <summary className={`${link} cursor-pointer list-none text-white/85`}>
        <Icon aria-hidden className="size-5" />
        {item.label}
        <ChevronDown aria-hidden className="ml-auto size-4 group-open:rotate-180" />
      </summary>
      <div className="ml-6 flex flex-col">
        {item.more!.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            onClick={onGo}
            aria-current={isHere(path, href) ? "page" : undefined}
            className={`${link} min-h-9 text-sm max-md:min-h-11 ${isHere(path, href) ? on : "text-white/80"}`}
          >
            {label}
          </Link>
        ))}
      </div>
    </details>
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

function Sidebar({ items }: { items: NavItem[] }) {
  return (
    <aside className="glass-navy sticky top-0 flex h-screen flex-col gap-4 p-3 max-md:hidden">
      <p className="flex h-12 shrink-0 items-center gap-2.5 px-1 text-base font-bold max-wide:justify-center">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#0b5cd5]">
          <CalendarPlus aria-hidden className="size-5" />
        </span>
        <span className="max-wide:sr-only">{PRODUCT}</span>
      </p>
      <nav aria-label="Main" className="flex min-h-0 flex-col gap-1 overflow-y-auto">
        {items.map((item) =>
          item.more ? (
            <div key={item.label}>
              <div className="max-wide:hidden">
                <Group item={item} />
              </div>
              <div className="wide:hidden">
                <NavLink item={item} compact />
              </div>
            </div>
          ) : (
            <NavLink key={item.label} item={item} compact />
          ),
        )}
      </nav>
      <div className="relative mt-auto h-52 shrink-0 overflow-hidden rounded-[14px] bg-linear-to-b from-[#1b4a94] to-[#0b2554] max-wide:hidden [@media(max-height:900px)]:hidden">
        <Placeholder label="Photo to add: our own or a licensed one" className="h-32 px-6 text-white/80" />
        <p className="absolute inset-x-4 bottom-4 text-lg leading-snug font-semibold">
          Run a more connected clinic
          <span aria-hidden className="mt-2 block h-1 w-10 rounded-full bg-[#4f9bff]" />
        </p>
      </div>
    </aside>
  );
}

const trigger =
  "flex h-11 items-center gap-2 rounded-[10px] px-2 text-sm font-medium transition-colors hover:bg-muted sm:px-3";
const row =
  "flex min-h-10 w-full cursor-pointer items-center rounded-[8px] px-3 text-left outline-none data-highlighted:bg-muted";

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

function ClinicSwitcher({ current, all, switchTo }: NonNullable<Props["clinic"]>) {
  const name = (
    <span className="flex min-w-0 items-center gap-2">
      <Building2 aria-hidden className="size-5 shrink-0 text-primary" />
      <span className="truncate max-lg:sr-only">{current.name}</span>
    </span>
  );
  if (all.length < 2) return <p className="flex shrink-0 items-center px-2 text-sm font-medium">{name}</p>;
  return (
    <Dropdown label="Switch clinic" button={name}>
      {all.map((c) => (
        <Menu.Item
          key={c.id}
          className={row}
          onClick={() => {
            const form = new FormData();
            form.set("clinicId", c.id);
            void switchTo(form);
          }}
        >
          {c.name}
        </Menu.Item>
      ))}
    </Dropdown>
  );
}

function TopBar({ search, clinic, notices, account, signOut }: Omit<Props, "items" | "children">) {
  return (
    <header className="glass sticky top-0 z-20 flex h-[72px] items-center gap-1 !rounded-none px-2 sm:gap-3 sm:px-4 wide:px-6">
      {clinic && <ClinicSwitcher {...clinic} />}
      <div className="flex min-w-0 flex-1 justify-center">{search}</div>
      <ThemeToggle />
      {notices && (
        <Dropdown
          label={`Notifications, ${notices.length}`}
          button={
            <span className="relative">
              <Bell aria-hidden className="size-5" />
              {notices.length > 0 && (
                <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary" />
              )}
            </span>
          }
        >
          {notices.length === 0 && <p className="px-3 py-2 text-muted-foreground">Nothing needs you.</p>}
          {notices.map((n) => (
            <Menu.LinkItem key={n.href} className={row} render={<Link href={n.href} />}>
              {n.label}
            </Menu.LinkItem>
          ))}
        </Dropdown>
      )}
      <Dropdown
        label="Your account"
        button={
          <>
            <span className="grid size-9 place-items-center rounded-full bg-[#0b2554] text-xs font-semibold text-white">
              {account.slice(0, 2).toUpperCase()}
            </span>
            <ChevronDown aria-hidden className="size-4 max-sm:hidden" />
          </>
        }
      >
        <p className="truncate px-3 py-2 text-muted-foreground">{account}</p>
        <Menu.LinkItem className={row} render={<Link href="/mfa" />}>
          Two-step sign-in
        </Menu.LinkItem>
        <Menu.Item className={row} onClick={() => void signOut()}>
          Sign out
        </Menu.Item>
      </Dropdown>
    </header>
  );
}

const PHONE = ["Dashboard", "Appointments", "Patients", "Billing"];

function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const tab =
    "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] text-white/85 aria-[current]:bg-[#0b5cd5] aria-[current]:font-semibold aria-[current]:text-white";
  const tabs = items.filter((i) => PHONE.includes(i.label) || items.length <= 5);
  const rest = items.filter((i) => !tabs.includes(i) || i.more);
  return (
    <nav aria-label="Main tabs" className="glass-navy fixed inset-x-0 bottom-0 z-20 flex md:hidden">
      {tabs.map((i) => {
        const Icon = ICONS[i.label] ?? Home;
        return (
          <Link key={i.label} href={i.href} aria-current={holds(path, i) ? "page" : undefined} className={tab}>
            <Icon aria-hidden className="size-5" />
            {i.label}
          </Link>
        );
      })}
      {rest.length > 0 && (
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger className={tab}>
            <MoreHorizontal aria-hidden className="size-5" />
            Menu
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-30 bg-[#0b2554]/40" />
            <Dialog.Popup className="glass-navy fixed inset-x-0 bottom-0 z-40 flex max-h-[80vh] flex-col overflow-y-auto rounded-t-[14px] p-3 outline-none">
              <Dialog.Title className="sr-only">More pages</Dialog.Title>
              {rest.map((i) =>
                i.more ? (
                  <Group key={i.label} item={i} onGo={() => setOpen(false)} />
                ) : (
                  <NavLink key={i.label} item={i} onGo={() => setOpen(false)} />
                ),
              )}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </nav>
  );
}

export function Shell({ items, children, ...top }: Props) {
  return (
    <div className="min-h-screen md:grid md:grid-cols-[76px_minmax(0,1fr)] wide:grid-cols-[240px_minmax(0,1fr)]">
      <Sidebar items={items} />
      <div className="min-w-0 max-md:pb-16">
        <TopBar {...top} />
        {children}
      </div>
      <BottomNav items={items} />
    </div>
  );
}
