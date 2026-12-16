"use client";

import { WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(change: () => void) {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p role="alert" className="flex items-center gap-2 border-b bg-checked-in/10 px-4 py-2 text-sm text-checked-in">
      <WifiOff aria-hidden className="size-4" />
      You are offline. What you see may be old, and changes will not be saved.
    </p>
  );
}
