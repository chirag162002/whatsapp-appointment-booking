import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { signOut, turnOffSecondStep } from "@/features/auth/actions";
import { CodeForm, SetUpSecondStep } from "@/features/auth/second-step";
import { createClient } from "@/lib/db/server";

// Not behind requireViewer, which sends people here.
export default async function SecondStepPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const listed = await supabase.auth.mfa.listFactors();
  if (listed.error) throw listed.error;
  const factor = listed.data.totp[0];
  const passed = data.claims.aal === "aal2";

  return (
    <main className="surface mx-auto my-[8vh] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold tracking-tight">Two-step sign-in</h1>
      {!factor && <SetUpSecondStep />}
      {factor && !passed && <CodeForm factorId={factor.id} />}
      {factor && passed && (
        <>
          <p role="status">Two-step sign-in is on.</p>
          <Link href="/" className="underline">
            Continue
          </Link>
          <details>
            <summary className="cursor-pointer text-sm">Turn it off</summary>
            <ActionForm action={turnOffSecondStep} submit="Turn off" variant="destructive">
              <input type="hidden" name="factorId" value={factor.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="sure" required /> My password alone will be enough to sign in
              </label>
            </ActionForm>
          </details>
        </>
      )}
      <form action={signOut}>
        <Button type="submit" variant="outline">
          Sign out
        </Button>
      </form>
    </main>
  );
}
