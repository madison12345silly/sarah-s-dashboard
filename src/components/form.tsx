"use client";
import { createContext, use, useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { initialFormState, type FormState } from "@/lib/form-state";
import { buttonClass } from "@/components/ui";

type Ctx = FormState & { submitted?: FormData; version: number };
const Ctx = createContext<Ctx>({ ...initialFormState, version: 0 });

type Action = (prev: FormState, data: FormData) => Promise<FormState>;

/** A form bound to a server action. Fields read their error messages from the result. */
export function ActionForm({ action, children, className, resetOnSuccess }: { action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean }) {
  // Keep what was submitted: React resets uncontrolled fields after an action, and a failed save
  // must show the values the errors refer to, not the old saved ones.
  const [state, formAction] = useActionState(async (prev: Ctx, data: FormData): Promise<Ctx> => {
    const result = await action(prev, data);
    return { ...result, submitted: result.status === "error" ? data : undefined, version: prev.version + 1 };
  }, { ...initialFormState, version: 0 });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok" && resetOnSuccess) ref.current?.reset();
    if (state.status === "error" && state.fieldErrors) {
      const first = Object.keys(state.fieldErrors)[0];
      ref.current?.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    }
  }, [state, resetOnSuccess]);
  return (
    <Ctx value={state}>
      <form ref={ref} action={formAction} className={className} noValidate>
        {children}
      </form>
    </Ctx>
  );
}

export function FormMessage() {
  const s = use(Ctx);
  const [visibleAt, setVisibleAt] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (s.status !== "ok") return;
    const t = setTimeout(() => setVisibleAt(s.savedAt), 4000);
    return () => clearTimeout(t);
  }, [s]);
  if (s.status === "error")
    return (
      <p role="alert" className="rounded-md border border-danger bg-danger-soft px-3 py-2 text-danger">
        {s.message ?? "Please fix the highlighted fields."}
      </p>
    );
  if (s.status === "ok" && visibleAt !== s.savedAt)
    return (
      <p role="status" className="rounded-md border border-ok/40 bg-ok-soft px-3 py-2 text-ok">
        ✓ {s.message ?? "Saved"}
      </p>
    );
  return <p role="status" className="sr-only" />;
}

export function SubmitButton({ children, variant = "primary", name, value }: { children: ReactNode; variant?: "primary" | "secondary" | "danger"; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-disabled={pending} className={buttonClass(variant)}>
      {pending ? "Saving…" : children}
    </button>
  );
}

function useField(name: string) {
  const s = use(Ctx);
  const id = useId();
  const error = s.fieldErrors?.[name];
  return { id, error, errorId: `${id}-err`, hintId: `${id}-hint`, submitted: s.submitted, version: s.version };
}

/** The value to show: what was just submitted (after a failed save), else the saved value. */
function shown(f: ReturnType<typeof useField>, name: string, saved: string | number | null | undefined) {
  if (f.submitted) return String(f.submitted.get(name) ?? "");
  return saved ?? "";
}

const inputClass = (error?: string) =>
  `w-full rounded-md border bg-surface px-2.5 py-1.5 ${error ? "border-danger" : "border-field"} focus-visible:outline-2`;

type FieldProps = { label: string; name: string; hint?: string; required?: boolean; className?: string };

function Shell({ label, hint, required, className, id, error, errorId, hintId, children }: FieldProps & { id: string; error?: string; errorId: string; hintId: string } & { children: ReactNode }) {
  return (
    <div className={`flex flex-col gap-1 ${className ?? ""}`}>
      <label htmlFor={id} className="font-medium">
        {label}
        {required && <span className="text-muted"> (required)</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs font-medium text-danger">
          ⚠ {error}
        </p>
      )}
    </div>
  );
}

export function TextField(props: FieldProps & { defaultValue?: string | number | null; type?: string; autoComplete?: string; step?: string; min?: number; max?: number; placeholder?: string }) {
  const f = useField(props.name);
  return (
    <Shell {...props} {...f}>
      <input
        key={f.version}
        id={f.id}
        name={props.name}
        type={props.type ?? "text"}
        defaultValue={props.type === "password" ? "" : shown(f, props.name, props.defaultValue)}
        autoComplete={props.autoComplete}
        step={props.step}
        min={props.min}
        max={props.max}
        placeholder={props.placeholder}
        required={props.required}
        aria-invalid={!!f.error}
        aria-describedby={f.error ? f.errorId : props.hint ? f.hintId : undefined}
        className={inputClass(f.error)}
      />
    </Shell>
  );
}

export function TextArea(props: FieldProps & { defaultValue?: string | null; rows?: number }) {
  const f = useField(props.name);
  return (
    <Shell {...props} {...f}>
      <textarea
        key={f.version}
        id={f.id}
        name={props.name}
        rows={props.rows ?? 3}
        defaultValue={shown(f, props.name, props.defaultValue)}
        aria-invalid={!!f.error}
        aria-describedby={f.error ? f.errorId : props.hint ? f.hintId : undefined}
        className={inputClass(f.error)}
      />
    </Shell>
  );
}

export function SelectField(props: FieldProps & { defaultValue?: string | null; options: { value: string; label: string }[]; blank?: string }) {
  const f = useField(props.name);
  return (
    <Shell {...props} {...f}>
      <select
        key={f.version}
        id={f.id}
        name={props.name}
        defaultValue={shown(f, props.name, props.defaultValue)}
        aria-invalid={!!f.error}
        aria-describedby={f.error ? f.errorId : props.hint ? f.hintId : undefined}
        className={inputClass(f.error)}
      >
        {props.blank !== undefined && <option value="">{props.blank}</option>}
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function Checkbox({ label, name, defaultChecked, hint }: { label: string; name: string; defaultChecked?: boolean; hint?: string }) {
  const f = useField(name);
  return (
    <div className="flex flex-col gap-0.5">
      <label className="flex items-center gap-2">
        <input key={f.version} type="checkbox" name={name} defaultChecked={f.submitted ? f.submitted.has(name) : defaultChecked} className="h-4 w-4 accent-[var(--color-accent)]" aria-describedby={hint ? f.hintId : undefined} />
        <span>{label}</span>
      </label>
      {hint && (
        <p id={f.hintId} className="pl-6 text-xs text-muted">
          {hint}
        </p>
      )}
      {f.error && <p className="pl-6 text-xs font-medium text-danger">⚠ {f.error}</p>}
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export function WeekdayPicker({ label, name, defaultValue }: { label: string; name: string; defaultValue: number[] }) {
  const f = useField(name);
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {DAYS.map((d, i) => (
          <label key={d} className="flex items-center gap-1.5 rounded-full border border-field px-2.5 py-1 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input key={f.version} type="checkbox" name={name} value={i + 1} defaultChecked={f.submitted ? f.submitted.getAll(name).includes(String(i + 1)) : defaultValue.includes(i + 1)} className="h-3.5 w-3.5 accent-[var(--color-accent)]" />
            {d}
          </label>
        ))}
      </div>
      {f.error && <p className="text-xs font-medium text-danger">⚠ {f.error}</p>}
    </fieldset>
  );
}

export function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        {description && <p className="text-muted">{description}</p>}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
}
