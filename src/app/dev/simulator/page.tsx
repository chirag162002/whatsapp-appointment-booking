import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { whatsappMode } from "@/lib/env";
import { Simulator } from "./simulator";

export default async function SimulatorPage() {
  if (whatsappMode() !== "simulator" || process.env.VERCEL_ENV === "production") notFound();
  const { membership } = await requireMember(["owner", "receptionist"]);
  return <Simulator clinic={membership.clinics.name} />;
}
