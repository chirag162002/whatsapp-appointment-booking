import Link from "next/link";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mergePatients } from "@/features/patients/actions";
import { searchPatients } from "@/features/patients/search";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/db/server";

export default async function MergePage({ searchParams }: PageProps<"/patients/merge">) {
  const { membership } = await requireMember(["owner", "receptionist"]);
  const params = await searchParams;
  const keepId = z.uuid().safeParse(params.keep).data;
  const dropId = z.uuid().safeParse(params.drop).data;
  const q = String(params.q ?? "");
  const supabase = await createClient();

  const load = async (id: string) => {
    const { data, error } = await supabase
      .from("patients")
      .select("id, name, birth_year, relation, contacts(phone), appointments(count)")
      .eq("id", id)
      .eq("clinic_id", membership.clinic_id)
      .is("merged_into", null)
      .maybeSingle();
    if (error) throw error;
    return data;
  };
  const keep = keepId ? await load(keepId) : null;
  if (!keep) {
    return (
      <p>
        Open a <Link href="/patients" className="underline">patient</Link> and choose Merge.
      </p>
    );
  }
  const drop = dropId && dropId !== keep.id ? await load(dropId) : null;
  const found = !drop && q ? await searchPatients(membership.clinic_id, q, 10) : [];
  const matches = found.filter((m) => m.id !== keep.id);

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight">Merge duplicate records</h1>
      {!drop && (
        <>
          <p className="text-sm">Find the duplicate of {keep.name}.</p>
          <form className="flex gap-2">
            <input type="hidden" name="keep" value={keep.id} />
            <Input name="q" aria-label="Find duplicate" placeholder="Name or phone" defaultValue={q} />
            <Button type="submit" variant="outline">
              Find
            </Button>
          </form>
          <ul className="divide-y text-sm">
            {matches.map((m) => (
              <li key={m.id} className="py-2">
                <Link href={`/patients/merge?keep=${keep.id}&drop=${m.id}`} className="underline">
                  {m.name}
                </Link>{" "}
                <span className="text-muted-foreground">{m.contacts.phone}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {drop && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { title: "Keep", p: keep },
              { title: "Remove", p: drop },
            ].map(({ title, p }) => (
              <div key={p.id} className="surface p-3 text-sm">
                <h2 className="text-base font-bold">{title}</h2>
                <p>{p.name}</p>
                <p>{p.contacts.phone}</p>
                <p>
                  {p.relation}
                  {p.birth_year && `, born ${p.birth_year}`}
                </p>
                <p>{p.appointments[0]?.count ?? 0} appointments</p>
              </div>
            ))}
          </div>
          <Link href={`/patients/merge?keep=${drop.id}&drop=${keep.id}`} className="text-sm underline">
            Swap which one is kept
          </Link>
          <p className="text-sm">
            All appointments move to {keep.name} ({keep.contacts.phone}). This cannot be undone.
          </p>
          <ActionForm
            key={`${keep.id}${drop.id}`}
            action={mergePatients}
            submit="Merge records"
            variant="destructive"
          >
            <input type="hidden" name="keep" value={keep.id} />
            <input type="hidden" name="drop" value={drop.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" required /> These are the same person
            </label>
          </ActionForm>
        </>
      )}
    </div>
  );
}
