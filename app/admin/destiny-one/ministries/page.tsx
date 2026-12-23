"use client";

// Ministries: the list leaders pick from when they link a chat (Production,
// Worship...). Renaming one renames it on its chats; hiding one only stops it
// being picked. API: /api/admin/destiny-one/ministries.

import { useCallback, useState } from "react";
import { Badge, EmptyState, ErrorNote, LoadFailed, PageHeader, TableSkeleton, cardClass, ghostBtn, inputClass, labelClass, primaryBtn } from "@/components/admin/AdminUI";
import { adminSend } from "@/lib/destinyOne/adminClient";
import { ADMIN_API, type AdminMinistry } from "@/lib/destinyOne/adminTypes";
import { fetchAdminArray, useAdminLoader } from "@/lib/useAdminLoader";

export default function MinistriesPage() {
  const [ministries, setMinistries] = useState<AdminMinistry[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setMinistries(await fetchAdminArray<AdminMinistry>(`${ADMIN_API}/ministries`)), []);
  const { loading, error, setError, loadFailed, reload } = useAdminLoader(load);

  async function send(method: "POST" | "PATCH", path: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setError("");
    const res = await adminSend(method, path, body);
    if (res.ok) await load().catch(() => setError("Saved, but the list couldn't be refreshed."));
    else setError(res.error);
    setBusy(false);
    return res.ok;
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <PageHeader
        title="Ministries"
        subtitle="A chat in Destiny One can be linked to a ministry, such as Production or Worship, or to a Connect Group from ChurchSuite. This is the list of ministries leaders pick from."
        back={{ href: "/admin/destiny-one", label: "Destiny One" }}
      />
      <ErrorNote>{loadFailed ? "" : error}</ErrorNote>

      {loading ? (
        <TableSkeleton columns={2} />
      ) : loadFailed ? (
        <LoadFailed onRetry={reload} />
      ) : (
        <div className="space-y-5">
          <form
            className={`${cardClass} flex flex-wrap items-end gap-3 p-5`}
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send("POST", "/ministries", { name })) setName("");
            }}
          >
            <div className="min-w-56 flex-1">
              <label className={labelClass} htmlFor="ministry-name">New ministry</label>
              <input id="ministry-name" className={inputClass} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </div>
            <button className={primaryBtn} disabled={busy || !name.trim()}>Add</button>
          </form>

          {ministries.length === 0 ? (
            <EmptyState icon="diversity_3" title="No ministries yet" hint="Add the first one above." />
          ) : (
            <ul className="space-y-2">
              {ministries.map((m) => (
                <Row key={m.id} ministry={m} busy={busy} onSave={(body) => send("PATCH", `/ministries/${m.id}`, body)} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ ministry: m, busy, onSave }: { ministry: AdminMinistry; busy: boolean; onSave: (body: { name?: string; active?: boolean }) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const chats = `${m.chatCount} ${m.chatCount === 1 ? "chat" : "chats"}`;

  if (draft !== null) {
    return (
      <li>
        <form
          className={`${cardClass} flex flex-wrap items-center gap-3 px-5 py-4`}
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSave({ name: draft })) setDraft(null);
          }}
        >
          <input aria-label={`New name for ${m.name}`} autoFocus className={`${inputClass} min-w-48 flex-1`} value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} />
          <button type="button" className={ghostBtn} onClick={() => setDraft(null)}>Cancel</button>
          <button className={primaryBtn} disabled={busy || !draft.trim() || draft.trim() === m.name}>Save</button>
        </form>
      </li>
    );
  }
  return (
    <li className={`${cardClass} flex flex-wrap items-center gap-3 px-5 py-4`}>
      <span className="flex-1">
        <span className="block font-bold">{m.name}</span>
        <span className="block text-sm text-destiny-grey/55 dark:text-white/55">{chats}</span>
      </span>
      {!m.active && <Badge tone="grey">Hidden</Badge>}
      <button className={ghostBtn} disabled={busy} aria-label={`Rename ${m.name}`} onClick={() => setDraft(m.name)}>Rename</button>
      <button className={ghostBtn} disabled={busy} aria-label={`${m.active ? "Hide" : "Show"} ${m.name}`} onClick={() => void onSave({ active: !m.active })}>{m.active ? "Hide" : "Show"}</button>
    </li>
  );
}
