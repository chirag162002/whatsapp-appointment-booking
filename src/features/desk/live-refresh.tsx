"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

const POLL_MS = 15_000;

/**
 * Reloads the page's data when any appointment of the clinic changes. The
 * message is only a signal; the reload goes through row-level security.
 * While the live connection is down it polls and says so.
 */
export function LiveRefresh({ clinicId }: { clinicId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"connecting" | "live" | "stale">("connecting");

  useEffect(() => {
    const supabase = createBrowserClient(supabaseUrl(), supabasePublishableKey());
    let timer: ReturnType<typeof setTimeout> | undefined;
    let connected = false;
    let closed = false;
    // Several changes arriving together cause one reload.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 200);
    };
    const channel = supabase
      .channel(`queue:${clinicId}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, refresh);

    // Private channels need the user's token before joining.
    void supabase.realtime.setAuth().then(() => {
      if (closed) return;
      channel.subscribe((status) => {
        connected = status === "SUBSCRIBED";
        setState(connected ? "live" : "stale");
        if (connected) refresh(); // catch up on anything missed
      });
    });
    const poll = setInterval(() => {
      if (!connected) router.refresh();
    }, POLL_MS);

    return () => {
      closed = true;
      clearTimeout(timer);
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [clinicId, router]);

  return (
    <p role="status" aria-label="Connection" className="text-xs text-muted-foreground">
      {state === "live" && "Live"}
      {state === "connecting" && "Connecting…"}
      {state === "stale" && (
        <span className="text-destructive">
          Live updates are off. This list may be up to 15 seconds old.
        </span>
      )}
    </p>
  );
}
