import Link from "next/link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";

type Props = { title: string; links: { href: string; label: string }[] };

export function AppHeader({ title, links }: Props) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
      <strong>{title}</strong>
      <nav className="flex flex-wrap gap-3 text-sm">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className="underline-offset-4 hover:underline">
            {link.label}
          </Link>
        ))}
      </nav>
      <form action={signOut} className="ml-auto">
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </header>
  );
}
