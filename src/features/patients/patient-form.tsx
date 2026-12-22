import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { selectClass } from "@/features/desk/filters";
import { savePatient } from "./actions";

type Props = {
  next: "book" | "profile";
  walkIn?: boolean;
  patient?: {
    id: string;
    name: string;
    relation: string;
    birth_year: number | null;
    is_minor: boolean;
    phone: string;
  };
};

export function PatientForm({ next, walkIn, patient }: Props) {
  return (
    <ActionForm action={savePatient} submit={patient ? "Save" : "Add patient"}>
      <input type="hidden" name="next" value={next} />
      {walkIn && <input type="hidden" name="walkin" value="true" />}
      {patient && <input type="hidden" name="id" value={patient.id} />}
      <Field label="Patient name" name="name" defaultValue={patient?.name} required />
      <Field
        label="Mobile number"
        name="phone"
        type="tel"
        inputMode="tel"
        defaultValue={patient?.phone}
        required
      />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Relation to the number&apos;s owner
        <select name="relation" defaultValue={patient?.relation ?? "self"} className={selectClass}>
          <option value="self">Self</option>
          <option value="spouse">Spouse</option>
          <option value="child">Child</option>
          <option value="parent">Parent</option>
          <option value="other">Other</option>
        </select>
      </label>
      <Field
        label="Birth year (optional)"
        name="birthYear"
        type="number"
        defaultValue={patient?.birth_year ?? ""}
      />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isMinor" value="true" defaultChecked={patient?.is_minor} />
        Under 18
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="guardian" value="true" />
        If under 18: a parent or guardian is booking and agrees
      </label>
      {!patient && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="messages" value="true" className="mt-1" />
          <span>
            Agreed to appointment messages on WhatsApp. Ask: &quot;May we send your booking and
            reminders on WhatsApp? Reply STOP any time to end them.&quot;
          </span>
        </label>
      )}
    </ActionForm>
  );
}
