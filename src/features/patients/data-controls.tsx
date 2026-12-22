import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { erasePatient } from "./data-actions";

/** For the clinic owner, when a patient asks for their data or to be forgotten. */
export function DataControls({ patientId }: { patientId: string }) {
  return (
    <details className="surface p-4">
      <summary className="cursor-pointer font-medium">Patient data requests</summary>
      <p className="my-2 text-sm text-muted-foreground">
        Use these only after checking the request comes from this patient. Both cover everyone on the same number.
      </p>
      <form action="/api/patient-data" method="post" className="mb-4">
        <input type="hidden" name="patientId" value={patientId} />
        <Button type="submit" variant="outline">
          Download their data
        </Button>
      </form>
      <ActionForm action={erasePatient} submit="Erase their data" variant="destructive" className="flex flex-col items-start gap-2">
        <input type="hidden" name="patientId" value={patientId} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sure" value="yes" required /> Remove names, number and chat. This cannot be undone.
        </label>
      </ActionForm>
    </details>
  );
}
