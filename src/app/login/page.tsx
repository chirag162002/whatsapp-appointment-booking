import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { signIn } from "@/features/auth/actions";

export default function LoginPage() {
  return (
    <main className="surface mx-auto mt-[12vh] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
      <ActionForm action={signIn} submit="Sign in">
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </ActionForm>
      <p className="text-sm text-muted-foreground">
        Forgot your password? Make a new link with the clinic setup command.
      </p>
    </main>
  );
}
