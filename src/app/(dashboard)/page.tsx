import { requireMember } from "@/lib/auth";

export default async function TodayPage() {
  const { viewer, membership } = await requireMember();

  return (
    <>
      <h1 className="text-xl font-semibold">Today</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Signed in as {viewer.email} ({membership.role}). No bookings yet: clinic setup and booking
        arrive in the next phases.
      </p>
    </>
  );
}
