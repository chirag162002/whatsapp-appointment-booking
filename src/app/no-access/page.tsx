import Link from "next/link";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";

export default function NoAccessPage() {
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-2xl font-bold tracking-tight">No access</h1>
      <p>This login has no clinic. Run the clinic setup command.</p>
      <Link href="/" className="underline">
        Back to start
      </Link>
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </main>
  );
}
