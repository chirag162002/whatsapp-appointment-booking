import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { signIn } from "@/features/auth/actions";

export default function LoginPage() {
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold">Sign in</h1>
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
        Forgot your password? Ask your clinic owner for a new link.
      </p>
    </main>
  );
}
