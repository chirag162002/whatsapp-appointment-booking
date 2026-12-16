"use client";

/* eslint-disable @next/next/no-img-element -- a data URL has nothing to optimise */
import { useState, useTransition } from "react";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { startSecondStep, verifySecondStep, type Enrolment } from "./actions";

export function CodeForm({ factorId }: { factorId: string }) {
  return (
    <ActionForm action={verifySecondStep} submit="Verify">
      <input type="hidden" name="factorId" value={factorId} />
      <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
    </ActionForm>
  );
}

export function SetUpSecondStep() {
  const [enrolment, setEnrolment] = useState<Enrolment>(null);
  const [pending, start] = useTransition();

  if (!enrolment || "error" in enrolment) {
    return (
      <div className="flex flex-col gap-2">
        {enrolment && <p role="alert">{enrolment.error}</p>}
        <Button type="button" disabled={pending} onClick={() => start(async () => setEnrolment(await startSecondStep()))}>
          Set up
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">Scan this with an authenticator app, then enter the code it shows.</p>
      <img src={enrolment.qr} alt="QR code for your authenticator app" width={200} height={200} className="bg-white p-2" />
      <p className="text-sm">
        Or type this key: <code data-testid="totp-secret" className="break-all">{enrolment.secret}</code>
      </p>
      <CodeForm factorId={enrolment.factorId} />
    </div>
  );
}
