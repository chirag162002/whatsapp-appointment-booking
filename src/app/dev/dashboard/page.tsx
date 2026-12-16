// The dashboard design with demo data, for approval. Not in production.
// Try ?state=loading|empty|error|noaccess and ?role=doctor|receptionist.
import { notFound } from "next/navigation";
import { z } from "zod";
import { Dashboard } from "@/features/dashboard/dashboard";

const query = z.object({
  state: z.enum(["ready", "loading", "empty", "error", "noaccess"]).catch("ready"),
  role: z.enum(["owner", "doctor", "receptionist"]).catch("owner"),
});

export default async function DashboardPreview({ searchParams }: PageProps<"/dev/dashboard">) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const { state, role } = query.parse(await searchParams);
  return <Dashboard state={state} role={role} />;
}
