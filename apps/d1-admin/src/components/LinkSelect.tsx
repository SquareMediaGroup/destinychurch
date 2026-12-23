// What a chat is for: a ministry, a Connect Group, or nothing. The caller brings
// the options, since leaders and admins read them from different APIs.

import type { D1GroupLinkInput } from "@destiny/shared";

export interface LinkOptions {
  ministries: { id: string; name: string }[];
  connectGroups: { id: number; name: string }[] | null;
}

export function LinkSelect({ options, value, onChange }: { options: LinkOptions | undefined; value: D1GroupLinkInput; onChange: (link: D1GroupLinkInput) => void }) {
  return (
    <label className="field">
      <span>Linked to <span style={{ fontWeight: 400, color: "var(--subtle)" }}>Optional</span></span>
      <select
        className="input"
        value={value ? `${value.kind}:${value.id}` : ""}
        onChange={(e) => {
          const [kind, id] = e.target.value.split(":");
          onChange(kind === "ministry" ? { kind, id } : kind === "connect" ? { kind, id: Number(id) } : null);
        }}
      >
        <option value="">Nothing</option>
        {options?.ministries.length ? (
          <optgroup label="Ministries">{options.ministries.map((m) => <option key={m.id} value={`ministry:${m.id}`}>{m.name}</option>)}</optgroup>
        ) : null}
        {options?.connectGroups?.length ? (
          <optgroup label="Connect Groups">{options.connectGroups.map((g) => <option key={g.id} value={`connect:${g.id}`}>{g.name}</option>)}</optgroup>
        ) : null}
      </select>
    </label>
  );
}
