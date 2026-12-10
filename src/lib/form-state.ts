export type FormState = {
  status: "idle" | "ok" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Changes on every successful save so forms can reset or show a fresh confirmation. */
  savedAt?: number;
};
export const initialFormState: FormState = { status: "idle" };
