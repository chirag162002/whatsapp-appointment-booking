import { ActionForm } from "@/components/action-form";
import { addDataRequest } from "./actions";

export function RequestForm({ contactId }: { contactId: string }) {
  return (
    <details className="max-w-md">
      <summary className="cursor-pointer font-medium">Privacy request</summary>
      <p className="my-2 text-sm text-muted-foreground">
        Record what the person asked for. It covers everyone on this phone number, and the owner handles it.
      </p>
      <ActionForm action={addDataRequest} submit="Record request">
        <input type="hidden" name="id" value={contactId} />
        <select name="type" aria-label="Kind of request" className="h-9 rounded-md border bg-background px-2 text-sm">
          <option value="access">See their data</option>
          <option value="correction">Correct their data</option>
          <option value="deletion">Delete their data</option>
          <option value="grievance">Complaint</option>
        </select>
      </ActionForm>
    </details>
  );
}
