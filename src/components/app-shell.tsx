"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  BarChart3, Bell, Building2, CalendarClock, CalendarDays, CalendarPlus, ClipboardList, CreditCard, History,
  Inbox, KeyRound, ListChecks, LogOut, Megaphone, Menu, MessageCircle, Shield, ShieldCheck, Stethoscope,
  Tags, UserCog, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

const ICONS: Record<string, LucideIcon> = {
  "/": ClipboardList,
  "/book": CalendarPlus,
  "/queue": ListChecks,
  "/calendar": CalendarDays,
  "/patients": Users,
  "/inbox": Inbox,
  "/payments": Wallet,
  "/follow-ups": CalendarClock,
  "/onboarding": ShieldCheck,
  "/settings/branches": Building2,
  "/settings/services": Tags,
  "/settings/doctors": Stethoscope,
  "/settings/schedules": CalendarClock,
  "/settings/staff": UserCog,
  "/settings/whatsapp": MessageCircle,
  "/settings/notifications": Bell,
  "/broadcasts": Megaphone,
  "/reports": BarChart3,
  "/settings/payments": CreditCard,
  "/settings/privacy": Shield,
  "/settings/audit": History,
  "/mfa": KeyRound,
};

export type NavGroup = { label?: string; links: { href: string; label: string }[] };
type Props = { clinic: string; groups: NavGroup[]; signOut: () => Promise<void>; tools: ReactNode; children: ReactNode };

function Nav({ clinic, groups, signOut, onGo }: Omit<Props, "tools" | "children"> & { onGo?: () => void }) {
  const path = usePathname();
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <p className="px-2 pt-1 text-sm font-semibold leading-snug">{clinic}</p>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {groups.map((group, i) => (
          <div key={i} className="flex flex-col gap-0.5">
            {group.label && <p className="px-2 pb-1 text-xs text-white/60">{group.label}</p>}
            {group.links.map(({ href, label }) => {
              const Icon = ICONS[href] ?? ClipboardList;
              const active = href === "/" ? path === "/" : path.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onGo}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-md px-2 py-1 text-sm transition-colors duration-150 max-lg:min-h-11 ${
                    active ? "bg-[#0f766e] font-medium text-white" : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon aria-hidden className="size-[18px]" />
                  {label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <form action={signOut} className="border-t border-white/10 pt-2">
        <button
          type="submit"
          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-white/80 hover:bg-white/10 max-lg:min-h-11"
        >
          <LogOut aria-hidden className="size-[18px]" />
          Sign out
        </button>
      </form>
    </div>
  );
}

/** Sidebar from 1024px, a drawer below. */
export function AppShell(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="glass-nav sticky top-0 h-screen max-lg:hidden">
        <Nav {...props} />
      </aside>
      <div className="min-w-0">
        <header className="glass sticky top-0 z-20 flex items-center gap-2 !border-0 px-3 py-2 lg:px-5">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu" />}>
              <Menu aria-hidden />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-30 bg-black/40" />
              <Dialog.Popup className="glass-nav fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] outline-none data-open:animate-in data-open:slide-in-from-left">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <Dialog.Close
                  render={<Button variant="ghost" size="icon" className="absolute top-2 right-2 text-white" aria-label="Close menu" />}
                >
                  <X aria-hidden />
                </Dialog.Close>
                <Nav {...props} onGo={() => setOpen(false)} />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          {props.tools}
        </header>
        {props.children}
      </div>
    </div>
  );
}
