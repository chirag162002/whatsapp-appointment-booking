import { Button } from "@/components/ui/button";
import { clinicReport, labelOf, reportFilters, SECTIONS } from "@/features/reports/report";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";
import { formatRupees } from "@/lib/money";

const field = "h-9 rounded-md border bg-field px-2 text-sm";

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const { membership } = await requireMember(["owner"]);
  const filters = reportFilters(await searchParams);
  const supabase = await createClient();
  const [rows, branches, doctors] = await Promise.all([
    clinicReport(membership.clinic_id, filters),
    supabase.from("branches").select("id, name").eq("clinic_id", membership.clinic_id).order("name"),
    supabase.from("doctors").select("id, display_name").eq("clinic_id", membership.clinic_id).order("display_name"),
  ]);
  if (branches.error) throw branches.error;
  if (doctors.error) throw doctors.error;

  const total = (label: string) => rows.find((r) => r.section === "total" && r.label === label)?.value ?? 0;
  const attended = total("completed") + total("no_show");
  const noShowRate = attended ? `${Math.round((total("no_show") / attended) * 100)}%` : "–";
  const query = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => Boolean(e[1])),
  ).toString();

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          From
          <input type="date" name="from" defaultValue={filters.from} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          To
          <input type="date" name="to" defaultValue={filters.to} className={field} />
        </label>
        <select name="branch" aria-label="Branch" defaultValue={filters.branch ?? ""} className={field}>
          <option value="">All branches</option>
          {branches.data.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select name="doctor" aria-label="Doctor" defaultValue={filters.doctor ?? ""} className={field}>
          <option value="">All doctors</option>
          {doctors.data.map((d) => (
            <option key={d.id} value={d.id}>
              {d.display_name}
            </option>
          ))}
        </select>
        <Button type="submit">Show</Button>
      </form>
      <a href={`/api/exports/reports?${query}`} className="text-sm underline">
        Download CSV
      </a>
      <p className="text-sm">No-show rate: {noShowRate} (of visits that were completed or missed)</p>
      {Object.entries(SECTIONS).map(([section, title]) => {
        const found = rows.filter((r) => r.section === section);
        if (found.length === 0) return null;
        const sorted = section === "hour" ? [...found].sort((a, b) => a.label.localeCompare(b.label)) : found;
        return (
          <section key={section} aria-label={title}>
            <h2 className="mb-2 text-base font-bold">{title}</h2>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 text-sm">
              {sorted.map((r) => (
                <div key={r.label} className="contents">
                  <dt className="text-muted-foreground">{labelOf(section, r.label)}</dt>
                  <dd className="text-right">
                    {section === "money" || section === "method" ? formatRupees(r.value) : r.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}
