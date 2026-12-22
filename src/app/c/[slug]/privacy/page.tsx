// Public: patients have no account.
import { PolicyPage } from "@/features/policy/page";

export default async function Page({ params, searchParams }: PageProps<"/c/[slug]/privacy">) {
  return <PolicyPage slug={(await params).slug} lang={(await searchParams).lang} kind="privacy" />;
}
