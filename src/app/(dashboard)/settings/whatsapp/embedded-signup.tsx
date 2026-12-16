"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Facebook = {
  init: (options: object) => void;
  login: (callback: (r: { authResponse?: { code?: string } }) => void, options: object) => void;
};
declare global {
  interface Window {
    FB?: Facebook;
  }
}

type Ids = { wabaId: string; phoneNumberId: string };
type Props = { appId: string; configId: string; connected: boolean };

/** Meta's sign-up window. It returns a short-lived code and the account ids. */
export function EmbeddedSignup({ appId, configId, connected }: Props) {
  const router = useRouter();
  const ids = useRef<Ids | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    function listen(event: MessageEvent) {
      if (!/^https:\/\/([\w-]+\.)*facebook\.com$/.test(event.origin)) return;
      try {
        const data = JSON.parse(event.data);
        if (data.type === "WA_EMBEDDED_SIGNUP" && data.data?.phone_number_id) {
          ids.current = { wabaId: data.data.waba_id, phoneNumberId: data.data.phone_number_id };
        }
      } catch {
        // Other messages from the window are not ours.
      }
    }
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);

  async function finish(code: string) {
    if (!ids.current) return setMessage("Sign-up was not finished.");
    setMessage("Connecting…");
    const response = await fetch("/api/whatsapp/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, ...ids.current }),
    });
    setMessage(response.ok ? "Connected." : await response.text());
    router.refresh();
  }

  function start() {
    window.FB!.login(
      (r) => {
        if (r.authResponse?.code) void finish(r.authResponse.code);
        else setMessage("Sign-up was cancelled.");
      },
      { config_id: configId, response_type: "code", override_default_response_type: true, extras: { setup: {} } },
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Script
        src="https://connect.facebook.net/en_US/sdk.js"
        onReady={() => {
          window.FB?.init({ appId, autoLogAppEvents: true, xfbml: false, version: "v27.0" });
          setReady(true);
        }}
      />
      <Button type="button" onClick={start} disabled={!ready} className="self-start">
        {connected ? "Reconnect WhatsApp" : "Connect WhatsApp"}
      </Button>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
