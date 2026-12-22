import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/db/server";
import { privacy, terms, VERSION } from "./content";

type Props = { slug: string; lang: unknown; kind: "privacy" | "terms" };

export async function PolicyPage({ slug, lang, kind }: Props) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_clinic", { p_slug: slug });
  if (error) throw error;
  const clinic = data[0];
  if (!clinic) notFound();
  const language = lang === "hi" ? "hi" : "en";
  const policy = (kind === "privacy" ? privacy : terms)[language](clinic);

  return (
    <main lang={language} className="mx-auto flex max-w-2xl flex-col gap-4 p-4">
      <div className="surface flex flex-col gap-4 p-5">
        <h1 className="text-2xl font-bold tracking-tight">
          {policy.title}: {clinic.name}
        </h1>
        {policy.sections.map(([heading, lines]) => (
          <section key={heading} className="flex flex-col gap-1.5">
            <h2 className="text-base font-bold">{heading}</h2>
            {lines.map((line) => (
              <p key={line} className="text-sm">
                {line}
              </p>
            ))}
          </section>
        ))}
        <p className="flex flex-wrap gap-x-4 text-sm">
          <Link href={`/c/${slug}/${kind === "privacy" ? "terms" : "privacy"}?lang=${language}`} className="underline">
            {policy.other}
          </Link>
          <Link href={`/c/${slug}/${kind}?lang=${language === "en" ? "hi" : "en"}`} className="underline">
            {language === "en" ? "हिन्दी" : "English"}
          </Link>
        </p>
        <p className="text-xs text-muted-foreground">{VERSION}</p>
      </div>
    </main>
  );
}
