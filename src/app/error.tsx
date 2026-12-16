"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-3 p-6">
      <p>Something went wrong.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
