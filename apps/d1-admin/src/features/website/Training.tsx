// Training: a category, the teams in it, and each team's folders and pages.

import { useState, type ReactNode } from "react";
import { Form, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, Detail, Pill } from "@/components/kit";
import { Prose } from "@/components/Prose";
import { Empty, ErrorNote, Loading, PageHeader } from "@/components/ui";
import { plural } from "@/lib/format";
import { guard, useUnsaved } from "@/lib/nav";
import { send, useSite, type Row } from "@/lib/site";

type Panel = { kind: "category" | "group" | "folder" | "post"; row: Row | null } | null;

const shown = (on: boolean) => <Pill tone={on ? "ok" : "done"}>{on ? "Showing" : "Hidden"}</Pill>;
const CATEGORY: Field[] = [{ key: "name", label: "Name", required: true }, { key: "description", label: "What it's for", type: "area", rows: 2 }, { key: "icon", label: "Icon", hint: "A Material Symbols name." }, { key: "is_published", label: "Showing", type: "switch" }];
const GROUP: Field[] = [{ key: "name", label: "Name", required: true }, { key: "description", label: "What it's for", type: "area", rows: 2 }, { key: "is_published", label: "Showing", type: "switch" }];

function Line({ icon, name, sub, pill, current, onClick, onEdit }: { icon: "book" | "people" | "folder" | "page"; name: string; sub?: string; pill?: ReactNode; current?: boolean; onClick: () => void; onEdit?: () => void }) {
  return (
    <div className="card" style={{ display: "flex", alignItems: "center", borderColor: current ? "var(--orange)" : undefined }}>
      <button className="row" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14 }} aria-current={current} onClick={onClick}>
        <Icon name={icon} color="var(--subtle)" />
        <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontWeight: 600, display: "block" }}>{name}</span>{sub && <span className="subtle" style={{ fontSize: 12 }}>{sub}</span>}</span>
        {pill}
      </button>
      {onEdit && <button className="ib" aria-label={`Change ${name}`} onClick={onEdit} style={{ marginRight: 8 }}><Icon name="pencil" size={15} /></button>}
    </div>
  );
}

export function Training() {
  const [category, setCategory] = useState<Row | null>(null);
  const [group, setGroup] = useState<Row | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const categories = useSite<Row[]>("training/categories");
  const groups = useSite<Row[]>(category ? `training/subgroups?category_id=${category.id}` : null);
  const folders = useSite<Row[]>(group ? `training/folders?subgroup_id=${group.id}` : null);
  const posts = useSite<Row[]>(group ? `training/posts?subgroup_id=${group.id}` : null);
  const level = group ? posts : category ? groups : categories;
  const go = (c: Row | null, g: Row | null) => guard(() => { setCategory(c); setGroup(g); setPanel(null); });
  const show = (p: Panel) => guard(() => setPanel(p));
  const close = () => setPanel(null);
  const removing = (what: string): ["removing", string] => ["removing", `delete a training ${what}`];
  const folderOptions = (folders.data ?? []).map((f) => [f.id, f.name] as const);
  const post = panel?.kind === "post" ? panel.row : null;

  const list = (folder: string | null) => (posts.data ?? []).filter((p) => (p.folder_id ?? null) === folder).map((p) => (
    <Line key={p.id} icon="page" name={p.title} sub={p.summary} pill={shown(p.is_published)} current={post?.id === p.id} onClick={() => show({ kind: "post", row: p })} />
  ));

  return (
    <>
      <PageHeader title="Training" sub="What each team reads and signs off">
        {group && <button className="btn" onClick={() => show({ kind: "folder", row: null })}>New folder</button>}
        <button className="btn primary" onClick={() => show({ kind: group ? "post" : category ? "group" : "category", row: null })}>{group ? "New page" : category ? "New team" : "New category"}</button>
      </PageHeader>
      <div className="split">
        <div className="scroll">
          <div style={{ maxWidth: 720, margin: "0 auto", padding: "20px 24px 40px", display: "flex", flexDirection: "column", gap: 8 }}>
            <nav aria-label="Where you are" style={{ display: "flex", alignItems: "center", gap: 2, minHeight: 30 }}>
              <button className="btn ghost" onClick={() => go(null, null)}>All categories</button>
              {category && <><Icon name="chevronRight" size={13} /><button className="btn ghost" onClick={() => go(category, null)}>{category.name}</button></>}
              {group && <><Icon name="chevronRight" size={13} /><span style={{ fontWeight: 600, padding: "0 6px" }}>{group.name}</span></>}
            </nav>
            {level.isLoading && <Loading />}
            <ErrorNote error={level.error ?? folders.error} />
            {!category && categories.data?.map((c) => <Line key={c.id} icon="book" name={c.name} sub={c.description} pill={shown(c.is_published)} onClick={() => go(c, null)} onEdit={() => show({ kind: "category", row: c })} />)}
            {category && !group && groups.data?.map((g) => <Line key={g.id} icon="people" name={g.name} sub={[g.description, g.has_password && "Has a password"].filter(Boolean).join(". ")} pill={shown(g.is_published)} onClick={() => go(category, g)} onEdit={() => show({ kind: "group", row: g })} />)}
            {group && posts.data && (
              <>
                {list(null)}
                {folders.data?.map((f) => (
                  <section key={f.id} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}><Icon name="folder" /><h2 style={{ fontSize: 14, fontWeight: 700 }}>{f.name}</h2><button className="ib sm" aria-label={`Change ${f.name}`} onClick={() => show({ kind: "folder", row: f })}><Icon name="pencil" size={14} /></button></div>
                    {list(f.id)}
                  </section>
                ))}
              </>
            )}
            {level.data?.length === 0 && !(group && folders.data?.length) && <Empty title="Nothing here yet" />}
          </div>
        </div>

        {panel?.kind === "category" && (
          <Detail key={panel.row?.id ?? "new"} title={panel.row?.name ?? "New category"} onClose={close}>
            <Form fields={CATEGORY} initial={{ name: "", is_published: true, ...pick(panel.row, CATEGORY) }} action={panel.row ? "Save changes" : "Create"} onCancel={panel.row ? undefined : close} onSave={async (v) => { await (panel.row ? send("PATCH", `training/categories/${panel.row.id}`, v) : send("POST", "training/categories", { ...v, sort_order: categories.data?.length ?? 0 })); if (!panel.row) close(); }} />
            {panel.row && <div><Ask label="Delete" title={`Delete ${panel.row.name}?`} text="Every team and page in it goes too, for good." run={async () => { await send("DELETE", `training/categories/${panel.row!.id}`, undefined, removing("category")); close(); }} /></div>}
          </Detail>
        )}
        {panel?.kind === "group" && (
          <Detail key={panel.row?.id ?? "new"} title={panel.row?.name ?? "New team"} onClose={close}>
            <Form fields={[...GROUP, { key: "password", label: panel.row?.has_password ? "New password" : "Password", type: "password", hint: panel.row?.has_password ? "Leave blank to keep the one it has." : "Leave blank to let anyone in." }, ...(panel.row?.has_password ? [{ key: "clear_password", label: "Take the password off", type: "switch" as const }] : [])]} initial={{ is_published: true, ...pick(panel.row, GROUP) }} action={panel.row ? "Save changes" : "Create"} onCancel={panel.row ? undefined : close} onSave={async ({ password, ...v }) => { const body = { ...v, ...(password ? { password } : {}) }; await (panel.row ? send("PATCH", `training/subgroups/${panel.row.id}`, body) : send("POST", "training/subgroups", { ...body, category_id: category!.id })); close(); }} />
            {panel.row && <div><Ask label="Delete" title={`Delete ${panel.row.name}?`} text="Its folders and pages go too, for good." run={async () => { await send("DELETE", `training/subgroups/${panel.row!.id}`, undefined, removing("team")); close(); }} /></div>}
          </Detail>
        )}
        {panel?.kind === "folder" && group && (
          <Detail key={panel.row?.id ?? "new"} title={panel.row?.name ?? "New folder"} onClose={close}>
            <Form fields={[{ key: "name", label: "Name", required: true }]} initial={{ name: panel.row?.name }} action={panel.row ? "Save" : "Create"} onCancel={panel.row ? undefined : close} onSave={async (v) => { await (panel.row ? send("PATCH", `training/folders/${panel.row.id}`, v) : send("POST", "training/folders", { ...v, subgroup_id: group.id })); close(); }} />
            {panel.row && <div><Ask label="Delete folder" title={`Delete ${panel.row.name}?`} text="The pages in it stay, outside any folder." run={async () => { await send("DELETE", `training/folders/${panel.row!.id}`, undefined, removing("folder")); close(); }} /></div>}
          </Detail>
        )}
        {panel?.kind === "post" && group && <Page key={post?.id ?? "new"} row={post} group={group} folders={folderOptions} onClose={close} />}
      </div>
    </>
  );
}

const pick = (row: Row | null, fields: Field[]): Row => (row ? Object.fromEntries(fields.map((f) => [f.key, row[f.key]])) : {});

function Page({ row, group, folders, onClose }: { row: Row | null; group: Row; folders: (readonly [string, string])[]; onClose: () => void }) {
  const full = useSite<Row>(row ? `training/posts/${row.id}` : null);
  const [body, setBody] = useState<string | null>(null);
  useUnsaved(body !== null);
  const fields: Field[] = [
    { key: "title", label: "Title", required: true },
    { key: "summary", label: "In a line", type: "area", rows: 2 },
    { key: "folder_id", label: "Folder", type: "select", options: folders, half: true },
    { key: "min_read_seconds", label: "Seconds before they can tick it", type: "number", half: true },
    { key: "is_published", label: "Showing", type: "switch" },
  ];
  const ready = !row || full.data;
  return (
    <Detail title={row?.title ?? "New page"} sub={group.name} wide onClose={onClose}>
      {!ready && <Loading />}
      <ErrorNote error={full.error} />
      {ready && (
        <>
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h3>What it says</h3>
            <Prose start={full.data?.body ?? ""} onChange={setBody} />
            {row && <div style={{ display: "flex", gap: 8, alignItems: "center" }}><button className="btn" disabled={body === null} onClick={() => void send("PATCH", `training/posts/${row.id}`, { body }).then(() => setBody(null))}>Save the text</button>{body !== null && <span className="hint">The text has changes to save.</span>}</div>}
          </section>
          <Form fields={fields} initial={row ? pick(full.data!, fields) : { is_published: false, min_read_seconds: 0 }} action={row ? "Save changes" : "Create page"} onCancel={row ? undefined : onClose} onSave={async (v) => {
            const all = { ...v, ...(body !== null ? { body } : {}) };
            await (row ? send("PATCH", `training/posts/${row.id}`, all) : send("POST", "training/posts", { ...all, subgroup_id: group.id }));
            setBody(null);
            if (!row) onClose();
          }} />
          {row && <div><Ask label="Delete page" title={`Delete ${row.title}?`} text={`It goes for good, with the record of who in ${group.name} has read it.`} run={async () => { await send("DELETE", `training/posts/${row.id}`, undefined, ["removing", "delete a training page"]); onClose(); }} /></div>}
          {!row && <span className="hint">{plural(folders.length, "folder")} to choose from.</span>}
        </>
      )}
    </Detail>
  );
}
