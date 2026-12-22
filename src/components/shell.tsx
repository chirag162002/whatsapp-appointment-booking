"use client";

// A floating glass bar with the menu as pills, and a bottom bar on phones.
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import {
  CalendarPlus, ChevronDown, Home, Settings, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

const ICONS: Record<string, LucideIcon> = {
  Today: Home,
  "Add booking": CalendarPlus,
  Patients: Users,
  Settings,
};

/** A page, or a group of pages under one heading. */
export type NavItem = { label: string; href: string; more?: [label: string, href: string][] };
type Props = {
  items: NavItem[];
  search?: ReactNode;
  account: string;
  signOut: () => Promise<void>;
  clinicName: string;
  children: ReactNode;
};

const pill =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors duration-150";
const on = "bg-linear-to-r from-primary to-primary-bright text-primary-foreground shadow-md shadow-primary/25";
const off = "bg-muted/60 hover:bg-muted";

const isHere = (path: string, href: string) =>
  href === "/" ? path === href : path === href || path.startsWith(`${href}/`);
const holds = (path: string, item: NavItem) => (item.more ?? [["", item.href]]).some(([, href]) => isHere(path, href!));

const trigger = "flex h-11 cursor-pointer items-center gap-2 rounded-full px-1 text-sm font-medium transition-colors hover:bg-muted";
const row =
  "flex min-h-10 w-full cursor-pointer items-center rounded-md px-3 text-left outline-none data-highlighted:bg-muted";

function Dropdown({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={label} className={trigger}>
        {button}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-40">
          <Menu.Popup className="surface-overlay min-w-56 rounded-lg p-1.5 text-sm outline-none">{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function Tabs({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-1 justify-center gap-2 max-md:hidden">
      {items.map((item) => {
        const look = `${pill} ${holds(path, item) ? on : off}`;
        if (!item.more) {
          return (
            <Link key={item.label} href={item.href} aria-current={holds(path, item) ? "page" : undefined} className={look}>
              {item.label}
            </Link>
          );
        }
        return (
          <Menu.Root key={item.label}>
            <Menu.Trigger className={look}>
              {item.label}
              <ChevronDown aria-hidden className="size-4" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={8} className="z-40">
                <Menu.Popup className="surface-overlay min-w-56 rounded-lg p-1.5 text-sm outline-none">
                  {item.more.map(([label, href]) => (
                    <Menu.LinkItem key={href} className={row} closeOnClick render={<Link href={href} />}>
                      {label}
                    </Menu.LinkItem>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      })}
    </nav>
  );
}

function TopBar({ items, search, clinicName, account, signOut }: Omit<Props, "children">) {
  return (
    <header className="sticky top-0 z-20 px-3 pt-3 wide:px-5">
      <div className="surface-blur mx-auto flex min-h-16 max-w-[1240px] items-center gap-2 rounded-xl px-3 sm:gap-3 sm:px-4">
        <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2.5 text-base font-bold max-md:flex-1">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-primary-bright text-primary-foreground">
            <CalendarPlus aria-hidden className="size-5" />
          </span>
          <span className="truncate md:max-wide:sr-only md:max-w-80">{clinicName}</span>
        </Link>
        <Tabs items={items} />
        {search}
        <ThemeToggle />
        <Dropdown
          label="Your account"
          button={
            <span className="grid size-10 place-items-center rounded-full border-2 border-primary/30 bg-field text-xs font-semibold text-primary">
              {account.slice(0, 2).toUpperCase()}
            </span>
          }
        >
          <p className="truncate px-3 py-2 text-muted-foreground">{account}</p>
          <Menu.Item className={row} onClick={() => void signOut()}>
            Sign out
          </Menu.Item>
        </Dropdown>
      </div>
    </header>
  );
}

function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const tab =
    "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground aria-[current]:bg-muted aria-[current]:font-semibold aria-[current]:text-primary";
  return (
    <nav aria-label="Main tabs" className="surface-blur fixed inset-x-0 bottom-0 z-20 flex overflow-hidden rounded-t-lg md:hidden">
      {items.map((i) => {
        const Icon = ICONS[i.label] ?? Home;
        if (!i.more) {
          return (
            <Link key={i.label} href={i.href} aria-current={holds(path, i) ? "page" : undefined} className={tab}>
              <Icon aria-hidden className="size-5" />
              {i.label}
            </Link>
          );
        }
        return (
          <Dialog.Root key={i.label} open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className={tab} aria-current={holds(path, i) ? "page" : undefined}>
              <Icon aria-hidden className="size-5" />
              {i.label}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Backdrop className="fixed inset-0 z-30 bg-black/30" />
              <Dialog.Popup className="surface-overlay fixed inset-x-0 bottom-0 z-40 flex max-h-[80vh] flex-col overflow-y-auto rounded-t-xl p-3 outline-none">
                <Dialog.Title className="sr-only">{i.label}</Dialog.Title>
                {i.more.map(([label, href]) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={isHere(path, href) ? "page" : undefined}
                    className={`${pill} justify-center ${isHere(path, href) ? on : ""}`}
                  >
                    {label}
                  </Link>
                ))}
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      })}
    </nav>
  );
}

export function Shell({ children, ...top }: Props) {
  return (
    <div className="min-h-screen max-md:pb-16">
      <TopBar {...top} />
      {children}
      <BottomNav items={top.items} />
    </div>
  );
}
