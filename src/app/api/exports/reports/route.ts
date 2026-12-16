// Totals only, no patient data, so no export permission beyond being the owner.
import { clinicReport, labelOf, reportFilters, SECTIONS } from "@/features/reports/report";
import { getViewer, requireMember } from "@/lib/auth";
import { toCsv } from "@/lib/csv";

export async function GET(request: Request) {
  if (!(await getViewer())) return new Response("Sign in first.", { status: 401 });
  const { membership } = await requireMember(["owner"]);
  const filters = reportFilters(Object.fromEntries(new URL(request.url).searchParams));
  const rows = await clinicReport(membership.clinic_id, filters);

  const csv = toCsv([
    ["Section", "Item", "Value (money in rupees)"],
    ...rows.map((r) => [
      SECTIONS[r.section as keyof typeof SECTIONS],
      labelOf(r.section, r.label),
      r.section === "money" || r.section === "method" ? (r.value / 100).toFixed(2) : r.value,
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="report-${filters.from}-to-${filters.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
