import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { resumeSending } from "@/features/inbox/actions";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { whatsappMode } from "@/lib/env";
import { EmbeddedSignup } from "./embedded-signup";

export default async function WhatsAppPage() {
  const { membership } = await requireMember(["owner"]);
  const supabase = await createClient();
  const [account, templates] = await Promise.all([
    supabase.from("whatsapp_accounts").select("*").eq("clinic_id", membership.clinic_id).maybeSingle(),
    supabase.from("templates").select("*").eq("clinic_id", membership.clinic_id).order("name").order("language"),
  ]);
  if (account.error) throw account.error;
  if (templates.error) throw templates.error;
  const a = account.data;
  const appId = process.env.NEXT_PUBLIC_META_APP_ID;
  const configId = process.env.NEXT_PUBLIC_META_CONFIG_ID;

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">WhatsApp</h1>
      {a ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Number</dt>
          <dd>{a.display_phone}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{a.status === "connected" ? "Connected" : "Needs attention"}</dd>
          <dt className="text-muted-foreground">Booking form</dt>
          <dd>{a.flow_id ? "In use" : "Not set up. Patients book with lists and buttons."}</dd>
          {a.status_note && (
            <>
              <dt className="text-muted-foreground">Note</dt>
              <dd className="text-destructive">{a.status_note}</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="text-sm">No number connected yet.</p>
      )}
      {a?.status === "problem" && (
        <ActionForm action={resumeSending} submit="Fixed: send again" variant="outline" />
      )}
      {whatsappMode() === "simulator" ? (
        <p className="text-sm">
          Messages are not being sent. Try the chat in the{" "}
          <Link href="/dev/simulator" className="underline">
            simulator
          </Link>
          .
        </p>
      ) : appId && configId ? (
        <EmbeddedSignup appId={appId} configId={configId} connected={Boolean(a)} />
      ) : (
        <p className="text-sm">Ask the platform team to connect your number.</p>
      )}
      <p className="text-sm text-muted-foreground">
        Add a payment method in WhatsApp Manager, in INR, or replies stop after Meta&apos;s free tier.
      </p>
      {templates.data.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-bold">Message templates</h2>
          <ul className="divide-y text-sm">
            {templates.data.map((t) => (
              <li key={`${t.name}${t.language}`} className="flex flex-wrap justify-between gap-2 py-1">
                <span>
                  {t.name} ({t.language})
                </span>
                <span>
                  {t.status.toLowerCase()}
                  {t.rejection_reason && `: ${t.rejection_reason}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
