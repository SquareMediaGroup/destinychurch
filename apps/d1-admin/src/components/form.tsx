// One form for every website section: a list of fields in, the values out.
// Money is held in pennies, dates and times as the website stores them, so a
// page never converts anything itself.

import { useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { ErrorNote, Switch } from "@/components/ui";
import { errorText } from "@/lib/api";
import { useUnsaved } from "@/lib/nav";
import { upload, type Row } from "@/lib/site";

export type Option = readonly [value: string, label: string];

export interface Field {
  key: string;
  label: string;
  type?: "text" | "area" | "number" | "money" | "select" | "switch" | "date" | "moment" | "image" | "colour" | "checks" | "password" | "email" | "tags";
  hint?: string;
  placeholder?: string;
  options?: readonly Option[];
  rows?: number;
  half?: boolean;
  required?: boolean;
  max?: number;
  /** Only shown when this says so. */
  when?: (v: Row) => boolean;
  /** image: where to send it, extra form fields, and the key for its storage path. */
  to?: string;
  extra?: Record<string, string>;
  pathKey?: string;
}

export const options = <T extends string>(labels: Record<T, string>): Option[] => Object.entries(labels) as Option[];

const pad = (n: number) => String(n).padStart(2, "0");
/** ISO to what a date-and-time box holds, in this Mac's time, and back. */
export function toLocal(iso: unknown): string {
  const d = new Date(typeof iso === "string" ? iso : NaN);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocal = (v: string) => (v && !Number.isNaN(new Date(v).getTime()) ? new Date(v).toISOString() : null);

/** Choose a file; `busy` and any error are shown by whoever draws the button. */
export function useFilePick(onFile: (file: File) => Promise<void>, accept = "image/png,image/jpeg,image/webp,image/gif") {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept={accept || undefined}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setBusy(true);
        setError(null);
        onFile(file).catch((err: unknown) => setError(errorText(err))).finally(() => setBusy(false));
      }}
    />
  );
  return { input, busy, error, pick: () => ref.current?.click() };
}

function Picture({ field, values, set }: { field: Field; values: Row; set: (patch: Row) => void }) {
  const url = values[field.key] as string | null;
  const file = useFilePick(async (f) => {
    const sent = await upload<{ url: string; path?: string }>(field.to!, f, field.extra);
    set({ [field.key]: sent.url, ...(field.pathKey ? { [field.pathKey]: sent.path ?? null } : {}) });
  });
  return (
    <div className="field">
      <span>{field.label}</span>
      {url && <img className="pic" src={url} alt="" />}
      <div style={{ display: "flex", gap: 8 }}>
        {file.input}
        <button type="button" className="btn" disabled={file.busy} onClick={file.pick}>{file.busy ? "Sending…" : url ? "Change picture" : "Choose a picture"}</button>
        {url && <button type="button" className="btn danger-text" onClick={() => set({ [field.key]: null, ...(field.pathKey ? { [field.pathKey]: null } : {}) })}>Remove</button>}
      </div>
      {field.hint && <span className="hint" style={{ fontWeight: 400 }}>{field.hint}</span>}
      <ErrorNote error={file.error} />
    </div>
  );
}

function Money({ value, onChange, label }: { value: unknown; onChange: (pennies: number | null) => void; label: string }) {
  const [text, setText] = useState(value === null || value === undefined || value === "" ? "" : (Number(value) / 100).toFixed(2));
  return (
    <span style={{ position: "relative", display: "block" }}>
      <span aria-hidden="true" className="subtle" style={{ position: "absolute", left: 9, top: 8, fontSize: 13 }}>£</span>
      <input
        className="input"
        inputMode="decimal"
        aria-label={label}
        style={{ paddingLeft: 20 }}
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9.]/g, "");
          setText(t);
          onChange(t === "" || Number.isNaN(Number(t)) ? null : Math.round(Number(t) * 100));
        }}
      />
    </span>
  );
}

export function FieldInput({ field, values, set }: { field: Field; values: Row; set: (patch: Row) => void }) {
  const { key, label, type = "text", hint } = field;
  const value = values[key];
  const put = (v: unknown) => set({ [key]: v });
  const half = field.half ? " half" : "";

  if (type === "image") return <Picture field={field} values={values} set={set} />;
  if (type === "switch")
    return (
      <div className={`line${half}`}>
        <span>
          <span style={{ fontWeight: 600 }}>{label}</span>
          {hint && <span className="hint" style={{ display: "block" }}>{hint}</span>}
        </span>
        <Switch on={Boolean(value)} label={label} onChange={put} />
      </div>
    );
  if (type === "checks") {
    const picked = (value as string[] | null) ?? [];
    return (
      <div className={`field${half}`} role="group" aria-label={label}>
        <span>{label}</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {field.options!.map(([v, text]) => (
            <button key={v} type="button" className="chip outline" role="checkbox" aria-checked={picked.includes(v)} onClick={() => put(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v])}>{text}</button>
          ))}
        </div>
        {hint && <span className="hint" style={{ fontWeight: 400 }}>{hint}</span>}
      </div>
    );
  }

  let input: ReactNode;
  const common = { className: "input", "aria-label": label, placeholder: field.placeholder, maxLength: field.max };
  if (type === "area") input = <textarea {...common} rows={field.rows ?? 3} value={value ?? ""} onChange={(e) => put(e.target.value)} />;
  else if (type === "select")
    input = (
      <select {...common} value={value ?? ""} onChange={(e) => put(e.target.value === "" ? null : e.target.value)}>
        {!field.required && <option value="">{field.placeholder ?? "None"}</option>}
        {field.required && !value && <option value="">Choose…</option>}
        {field.options!.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    );
  else if (type === "money") input = <Money value={value} label={label} onChange={put} />;
  else if (type === "number") input = <input {...common} type="number" value={value ?? ""} onChange={(e) => put(e.target.value === "" ? null : Number(e.target.value))} />;
  else if (type === "date") input = <input {...common} type="date" value={(value as string | null)?.slice(0, 10) ?? ""} onChange={(e) => put(e.target.value || null)} />;
  else if (type === "moment") input = <input {...common} type="datetime-local" value={toLocal(value)} onChange={(e) => put(fromLocal(e.target.value))} />;
  else if (type === "colour") input = <input {...common} type="color" style={{ padding: 3 }} value={/^#[0-9a-f]{6}$/i.test(value ?? "") ? value : "#000000"} onChange={(e) => put(e.target.value)} />;
  else if (type === "tags")
    input = <input {...common} defaultValue={((value as string[] | null) ?? []).join(", ")} onChange={(e) => put(e.target.value.split(",").map((t) => t.trim()).filter(Boolean))} />;
  else input = <input {...common} type={type} autoComplete={type === "password" ? "new-password" : "off"} value={value ?? ""} onChange={(e) => put(e.target.value)} />;

  return (
    <label className={`field${half}`}>
      <span>{label}</span>
      {input}
      {hint && <span className="hint" style={{ fontWeight: 400 }}>{hint}</span>}
    </label>
  );
}

export function Fields({ fields, values, set }: { fields: readonly Field[]; values: Row; set: (patch: Row) => void }) {
  return <>{fields.filter((f) => !f.when || f.when(values)).map((f) => <FieldInput key={f.key} field={f} values={values} set={set} />)}</>;
}

/** What's typed, whether it differs from what's saved, and saving it. Marks the window as having unsaved changes. */
export function useDraft(initial: Row, onSave: (values: Row) => Promise<unknown>) {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsaved(dirty);
  const save = async (patch: Row = {}) => {
    const next = { ...values, ...patch };
    setBusy(true);
    setError(null);
    try {
      await onSave(next);
      setValues((now) => ({ ...now, ...patch }));
      setSaved(next);
      setDone(true);
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const set = (patch: Row) => {
    setDone(false);
    setValues((v) => ({ ...v, ...patch }));
  };
  return { values, set, dirty, busy, done: done && !dirty, error, save, reset: () => setValues(saved) };
}

/** Required things still blank, in words. */
export function missing(fields: readonly Field[], values: Row): string | null {
  const blank = fields.filter((f) => f.required && (!f.when || f.when(values)) && (values[f.key] === null || values[f.key] === undefined || String(values[f.key]).trim() === ""));
  return blank.length ? `Still needed: ${blank.map((f) => f.label.toLowerCase()).join(", ")}` : null;
}

export function Form({ fields, initial, action, onSave, onCancel, children }: { fields: readonly Field[]; initial: Row; action: string; onSave: (values: Row) => Promise<unknown>; onCancel?: () => void; children?: ReactNode }) {
  const d = useDraft(initial, onSave);
  const need = missing(fields, d.values);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!need) void d.save();
      }}
    >
      <Fields fields={fields} values={d.values} set={d.set} />
      {children}
      <ErrorNote error={d.error} />
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button className="btn primary" style={{ height: 34, padding: "0 16px" }} disabled={d.busy || Boolean(need) || (!d.dirty && !onCancel)}>{d.busy ? "Saving…" : action}</button>
        {onCancel && <button type="button" className="btn" style={{ height: 34 }} onClick={onCancel}>Cancel</button>}
        {d.done ? <span className="done" role="status" style={{ display: "flex", alignItems: "center", gap: 4 }}><Icon name="check" size={14} /> Saved</span> : d.dirty && need ? <span className="hint">{need}</span> : null}
      </div>
    </form>
  );
}
