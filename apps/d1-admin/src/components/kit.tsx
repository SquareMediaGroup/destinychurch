// The shape most website sections share: a searchable list, and beside it
// whatever is chosen, to read, change, act on or remove.

import { useState, type CSSProperties, type ReactNode } from "react";
import { Form, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Empty, ErrorNote, Loading, PageHeader, Seg, Sheet } from "@/components/ui";
import { errorText } from "@/lib/api";
import { guard } from "@/lib/nav";
import { useSite, type Row } from "@/lib/site";

export type Tone = "open" | "ok" | "bad" | "done";
export const Pill = ({ tone = "done", children }: { tone?: Tone; children: ReactNode }) => <span className={`pill ${tone}`}>{children}</span>;

export const money = (pennies: number | null | undefined) => ((pennies ?? 0) / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
export const day = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" }) : "";

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="search">
      <Icon name="search" size={14} />
      <input type="search" aria-label={label} placeholder="Search" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** Run something from a button: shows it's busy, and says if it failed. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, act };
}

/** A button that asks first, in words, before something that can't be undone. */
export function Ask({ label, title, text, action = label, className = "btn danger-text", style, disabled, run }: { label: ReactNode; title: string; text?: string; action?: ReactNode; className?: string; style?: CSSProperties; disabled?: boolean; run: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const { busy, error, act } = useAct();
  return (
    <>
      <button type="button" className={className} style={style} disabled={disabled} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <Sheet label={title} onClose={() => setOpen(false)}>
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>{title}</h2>
            {text && <p className="muted" style={{ lineHeight: "19px" }}>{text}</p>}
            <ErrorNote error={error} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
              <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className={`btn ${className.includes("danger") ? "danger" : "primary"}`} disabled={busy} onClick={() => void act(run).then((ok) => ok && setOpen(false))}>{busy ? "Working…" : action}</button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** A button for one quick change, with its failure shown under it. */
export function Do({ label, run, className = "btn", style, disabled }: { label: ReactNode; run: () => Promise<unknown>; className?: string; style?: CSSProperties; disabled?: boolean }) {
  const { busy, error, act } = useAct();
  return (
    <>
      <button type="button" className={className} style={style} disabled={busy || disabled} onClick={() => void act(run)}>{label}</button>
      <ErrorNote error={error} />
    </>
  );
}

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  return <dl className="kv">{shown.map(([k, v]) => [<dt key={`${k}-k`}>{k}</dt>, <dd key={k}>{v}</dd>])}</dl>;
}

export function Detail({ title, pill, sub, wide, onClose, children }: { title: string; pill?: ReactNode; sub?: ReactNode; wide?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <aside className={`detail${wide ? " wide" : ""}`} aria-label={title}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>{title}</h2>
          {sub && <div className="subtle selectable" style={{ fontSize: 12, marginTop: 3 }}>{sub}</div>}
        </div>
        {pill && <span style={{ marginTop: 4 }}>{pill}</span>}
        <button type="button" className="ib sm" aria-label="Close" onClick={() => guard(onClose)}><Icon name="x" size={14} /></button>
      </div>
      {children}
    </aside>
  );
}

export interface Column {
  label: string;
  width?: string;
  right?: boolean;
  cell: (r: Row) => ReactNode;
}

export function Table({ columns, rows, id, selected, onPick }: { columns: Column[]; rows: Row[]; id: (r: Row) => string; selected?: string | null; onPick?: (id: string) => void }) {
  return (
    <table className="tbl">
      <thead><tr>{columns.map((c) => <th key={c.label} scope="col" className={c.right ? "r" : undefined} style={{ width: c.width }}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const key = id(r);
          return (
            <tr key={key} className={onPick ? "pick" : undefined} aria-selected={onPick ? key === selected : undefined} onClick={() => onPick?.(key)}>
              {columns.map((c, i) =>
                i === 0 ? (
                  <th key={c.label} scope="row">{onPick ? <button type="button" className="pick-btn">{c.cell(r)}</button> : c.cell(r)}</th>
                ) : (
                  <td key={c.label} className={c.right ? "r" : undefined}>{c.cell(r)}</td>
                ),
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export interface Tab {
  key: string;
  label: string;
  match: (r: Row) => boolean;
}

export interface ResourceProps {
  title: string;
  sub?: (rows: Row[]) => ReactNode;
  /** Where the list comes from, and how to find it in the answer. */
  path: string;
  rows?: (data: Row) => Row[];
  id?: (r: Row) => string;
  name: (r: Row) => string;
  detailSub?: (r: Row) => ReactNode;
  pill?: (r: Row) => ReactNode;
  columns: Column[];
  tabs?: Tab[];
  search?: (r: Row) => string;
  /** Above the list: filters or a note. */
  above?: ReactNode;
  header?: ReactNode;
  wide?: boolean;
  /** What can be changed, and how to save it. */
  fields?: readonly Field[] | ((r: Row) => readonly Field[]);
  save?: (r: Row, values: Row) => Promise<unknown>;
  create?: { label: string; title: string; fields: readonly Field[]; initial: Row; send: (values: Row) => Promise<unknown>; action?: string };
  /** Shown before and after the form. */
  top?: (r: Row) => ReactNode;
  bottom?: (r: Row) => ReactNode;
  remove?: { label?: string; title: (r: Row) => string; text: string; send: (r: Row) => Promise<unknown>; when?: (r: Row) => boolean };
  empty: string;
  emptySub?: string;
  /** A row opened by a notification, a search result or the schedule; "new" starts a new one. */
  open?: string;
}

const pick = (fields: readonly Field[], r: Row): Row =>
  Object.fromEntries(fields.flatMap((f) => [[f.key, r[f.key] ?? null], ...(f.pathKey ? [[f.pathKey, r[f.pathKey] ?? null]] : [])]));

export function Resource(p: ResourceProps) {
  const id = p.id ?? ((r: Row) => String(r.id));
  const list = useSite<Row>(p.path);
  const all = list.data ? (p.rows ? p.rows(list.data) : (list.data as Row[])) : [];
  // An id opens that row; anything else that was passed is a search.
  const opened = p.open && all.some((r) => id(r) === p.open) ? p.open : null;
  const [typed, setTyped] = useState<string | null>(null);
  const query = typed ?? (p.open && p.open !== "new" && list.data && !opened ? p.open : "");
  const [tab, setTab] = useState<string | null>(null);
  const current = p.tabs?.find((t) => t.key === tab) ?? (opened ? undefined : p.tabs?.[0]);
  const [chosen, setChosen] = useState<string | null | undefined>(p.open === "new" ? "new" : undefined);
  const selected = chosen === undefined ? opened : chosen;
  const q = query.trim().toLowerCase();
  const rows = all.filter((r) => (q ? p.search?.(r).toLowerCase().includes(q) : !current || current.match(r)));
  const row = selected && selected !== "new" ? all.find((r) => id(r) === selected) : undefined;
  const fields = row && p.fields ? (typeof p.fields === "function" ? p.fields(row) : p.fields) : null;
  const choose = (next: string | null) => guard(() => setChosen(next));

  return (
    <>
      <PageHeader title={p.title} sub={list.data ? p.sub?.(all) : undefined}>
        {p.tabs && <Seg label="Show" value={q ? "" : current?.key ?? p.tabs[p.tabs.length - 1].key} options={p.tabs.map((t) => [t.key, t.label] as [string, string])} onChange={(t) => { setTyped(""); setTab(t); }} />}
        {p.search && <SearchBox label={`Search ${p.title.toLowerCase()}`} value={query} onChange={setTyped} />}
        {p.header}
        {p.create && <button className="btn primary" onClick={() => choose("new")}>{p.create.label}</button>}
      </PageHeader>
      <div className="split">
        <div className="scroll">
          {p.above}
          {list.isLoading && <Loading />}
          {list.error && <div style={{ padding: 24 }}><ErrorNote error={list.error} /></div>}
          {rows.length > 0 && <Table columns={p.columns} rows={rows} id={id} selected={selected} onPick={choose} />}
          {list.data && rows.length === 0 && <Empty title={q ? "Nothing matches" : p.empty} sub={q ? "Try fewer words." : p.emptySub} />}
        </div>
        {selected === "new" && p.create && (
          <Detail title={p.create.title} wide={p.wide} onClose={() => setChosen(null)}>
            <Form key="new" fields={p.create.fields} initial={p.create.initial} action={p.create.action ?? "Create"} onCancel={() => setChosen(null)} onSave={async (v) => {
              const made = (await p.create!.send(v)) as Row | undefined;
              await list.refetch();
              setChosen(made && typeof made === "object" && made.id !== undefined ? id(made) : null);
            }} />
          </Detail>
        )}
        {row && (
          <Detail key={id(row)} title={p.name(row)} pill={p.pill?.(row)} sub={p.detailSub?.(row)} wide={p.wide} onClose={() => setChosen(null)}>
            {p.top?.(row)}
            {fields && p.save && <Form fields={fields} initial={pick(fields, row)} action="Save changes" onSave={(v) => p.save!(row, v)} />}
            {p.bottom?.(row)}
            {p.remove && (!p.remove.when || p.remove.when(row)) && (
              <div style={{ borderTop: "0.5px solid var(--sep)", paddingTop: 16 }}>
                <Ask label={p.remove.label ?? "Delete"} title={p.remove.title(row)} text={p.remove.text} run={async () => {
                  await p.remove!.send(row);
                  setChosen(null);
                }} />
              </div>
            )}
          </Detail>
        )}
      </div>
    </>
  );
}
