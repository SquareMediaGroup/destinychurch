"use client";

// What a chat is for: a ministry, a Connect Group, or nothing. The options come
// from /api/admin/destiny-one/link-options.

import { useCallback, useState } from "react";
import { inputClass, labelClass } from "@/components/admin/AdminUI";
import { ADMIN_API, type AdminLinkOptions } from "@/lib/destinyOne/adminTypes";
import { fetchAdminJson, useAdminLoader } from "@/lib/useAdminLoader";
import type { D1GroupLink } from "@destiny/shared";

const valueOf = (l: D1GroupLink | null) => (l ? `${l.kind}:${l.id}` : "");

export function LinkSelect({ id, value, onChange }: { id: string; value: D1GroupLink | null; onChange: (link: D1GroupLink | null) => void }) {
  const [options, setOptions] = useState<AdminLinkOptions | null>(null);
  const load = useCallback(async () => setOptions(await fetchAdminJson<AdminLinkOptions>(`${ADMIN_API}/link-options`)), []);
  const { error } = useAdminLoader(load);

  const ministries: D1GroupLink[] = (options?.ministries ?? []).map((m) => ({ kind: "ministry", ...m }));
  const connect: D1GroupLink[] = (options?.connectGroups ?? []).map((g) => ({ kind: "connect", ...g }));
  const all = [...ministries, ...connect];
  // Still shown when it's a hidden ministry, or a group ChurchSuite doesn't list.
  const missing = value && !all.some((o) => valueOf(o) === valueOf(value)) ? value : null;

  return (
    <div>
      <label className={labelClass} htmlFor={id}>Linked to</label>
      <select
        id={id}
        className={inputClass}
        value={valueOf(value)}
        onChange={(e) => onChange([...all, ...(missing ? [missing] : [])].find((o) => valueOf(o) === e.target.value) ?? null)}
      >
        <option value="">Nothing</option>
        {missing && <option value={valueOf(missing)}>{missing.name}</option>}
        {ministries.length > 0 && (
          <optgroup label="Ministries">
            {ministries.map((o) => <option key={valueOf(o)} value={valueOf(o)}>{o.name}</option>)}
          </optgroup>
        )}
        {connect.length > 0 && (
          <optgroup label="Connect Groups">
            {connect.map((o) => <option key={valueOf(o)} value={valueOf(o)}>{o.name}</option>)}
          </optgroup>
        )}
      </select>
      {(error || options?.connectGroups === null) && (
        <p className="mt-1 text-xs text-danger">{error ? "The options couldn't be loaded." : "Connect Groups couldn't be loaded from ChurchSuite."}</p>
      )}
      {value?.kind === "connect" && (
        <p className="mt-1 text-xs text-destiny-grey/55 dark:text-white/55">People in this Connect Group on ChurchSuite can join the chat themselves.</p>
      )}
    </div>
  );
}
