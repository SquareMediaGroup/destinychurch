"use client";

// Team checklists: the serving-team checklists in Destiny One's Church tab
// (Tech Team, Kids Church, Host Team...). Edit the tasks, who gets the email
// when one is sent, which ChurchSuite rota names open each checklist for
// "You're serving today", and read every checklist sent.
// API: /api/admin/destiny-one/checklists. App side: lib/destinyOne/checklists.server.ts.

import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Badge,
  EmptyState,
  ErrorNote,
  FilterChips,
  LoadFailed,
  Modal,
  PageHeader,
  TableSkeleton,
  Toggle,
  cardClass,
  ghostBtn,
  inputClass,
  labelClass,
  primaryBtn,
} from "@/components/admin/AdminUI";
import { fetchAdminArray, fetchAdminJson, useAdminLoader } from "@/lib/useAdminLoader";
import { adminSend, formatDate } from "@/lib/destinyOne/adminClient";
import { ADMIN_API } from "@/lib/destinyOne/adminTypes";

interface Phase {
  name: string;
  items: string[];
}
interface Team {
  slug: string;
  name: string;
  sort: number;
  emailTo: string[];
}
interface Checklist {
  slug: string;
  teamSlug: string;
  name: string;
  sort: number;
  active: boolean;
  rotaMatch: string[];
  phases: Phase[];
  counts: string[];
  updatedAt: string;
}
interface Sent {
  id: string;
  checklistSlug: string | null;
  checklistName: string;
  teamName: string;
  memberName: string | null;
  serviceDate: string;
  done: string[];
  notDone: string[];
  counts: Record<string, number>;
  wentWell: string | null;
  notWell: string | null;
  improvements: string | null;
  servedWith: string[];
  emailedTo: number;
  createdAt: string;
}

type Tab = "checklists" | "sent";

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const list = (s: string) => s.split(/[,\n]/).map((l) => l.trim()).filter(Boolean);
const tasks = (c: Checklist) => c.phases.reduce((n, p) => n + p.items.length, 0);
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function TeamChecklistsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const tab: Tab = params.get("tab") === "sent" ? "sent" : "checklists";
  const [teams, setTeams] = useState<Team[]>([]);
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [sent, setSent] = useState<Sent[]>([]);
  const [editing, setEditing] = useState<{ checklist: Checklist; isNew: boolean } | null>(null);

  const load = useCallback(async () => {
    const [data, rows] = await Promise.all([
      fetchAdminJson<{ teams: Team[]; checklists: Checklist[] }>(`${ADMIN_API}/checklists`),
      fetchAdminArray<Sent>(`${ADMIN_API}/checklists/sent`),
    ]);
    setTeams(data.teams);
    setChecklists(data.checklists);
    setSent(rows);
  }, []);
  const { loading, error, setError, loadFailed, reload } = useAdminLoader(load);

  function saved(c: Checklist) {
    setChecklists((all) => (all.some((x) => x.slug === c.slug) ? all.map((x) => (x.slug === c.slug ? c : x)) : [...all, c]));
    setEditing(null);
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-10">
      <PageHeader
        title="Team checklists"
        subtitle="The serving checklists in Destiny One's Church tab. People on the ChurchSuite rota see theirs at the top of the tab; everyone else picks from the team list."
        back={{ href: "/admin/destiny-one", label: "Destiny One" }}
      />
      <ErrorNote>{error}</ErrorNote>

      <div className="mb-5">
        <FilterChips
          label="Show"
          value={tab}
          onChange={(v) => router.replace(v === "sent" ? "?tab=sent" : "?")}
          options={[
            { value: "checklists", label: "Checklists", count: checklists.length },
            { value: "sent", label: "Sent", count: sent.length },
          ]}
        />
      </div>

      {loading ? (
        <TableSkeleton columns={3} />
      ) : loadFailed ? (
        <LoadFailed onRetry={reload} />
      ) : tab === "sent" ? (
        <SentList sent={sent} />
      ) : (
        <div className="space-y-6">
          {teams.map((team) => (
            <TeamCard
              key={team.slug}
              team={team}
              checklists={checklists.filter((c) => c.teamSlug === team.slug)}
              onTeam={(t) => setTeams((all) => all.map((x) => (x.slug === t.slug ? t : x)))}
              onError={setError}
              onEdit={(c) => setEditing({ checklist: c, isNew: false })}
              onAdd={() =>
                setEditing({
                  isNew: true,
                  checklist: {
                    slug: "",
                    teamSlug: team.slug,
                    name: "",
                    sort: checklists.filter((c) => c.teamSlug === team.slug).length,
                    active: true,
                    rotaMatch: [],
                    phases: [
                      { name: "Before the service", items: [] },
                      { name: "During the service", items: [] },
                      { name: "After the service", items: [] },
                    ],
                    counts: [],
                    updatedAt: "",
                  },
                })
              }
            />
          ))}
        </div>
      )}

      {editing && <Editor initial={editing.checklist} isNew={editing.isNew} teams={teams} onClose={() => setEditing(null)} onSaved={saved} />}
    </div>
  );
}

function TeamCard({
  team,
  checklists,
  onTeam,
  onError,
  onEdit,
  onAdd,
}: {
  team: Team;
  checklists: Checklist[];
  onTeam: (t: Team) => void;
  onError: (e: string) => void;
  onEdit: (c: Checklist) => void;
  onAdd: () => void;
}) {
  const [emails, setEmails] = useState(team.emailTo.join(", "));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const changed = emails.trim() !== team.emailTo.join(", ");

  async function saveEmails() {
    setBusy(true);
    setDone(false);
    const res = await adminSend<Team>("PATCH", `/checklists/teams/${team.slug}`, { name: team.name, emailTo: list(emails) });
    setBusy(false);
    if (!res.ok) return onError(res.error);
    onTeam(res.data);
    setEmails(res.data.emailTo.join(", "));
    setDone(true);
  }

  return (
    <section className={`${cardClass} p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[#1d1d1f] dark:text-white">{team.name}</h2>
        <button type="button" className={ghostBtn} onClick={onAdd}>
          Add checklist
        </button>
      </div>

      <div className="mt-4">
        <label className={labelClass} htmlFor={`emails-${team.slug}`}>
          Email sent checklists to
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id={`emails-${team.slug}`}
            className={`${inputClass} min-w-0 flex-1 basis-72`}
            value={emails}
            onChange={(e) => {
              setEmails(e.target.value);
              setDone(false);
            }}
            placeholder="leader@example.com, another@example.com"
          />
          <button type="button" className={primaryBtn} disabled={!changed || busy} onClick={saveEmails}>
            {busy ? "Saving" : done ? "Saved" : "Save"}
          </button>
        </div>
        {team.emailTo.length === 0 && (
          <p className="mt-1.5 text-[13px] text-[#b25000]">No one gets an email yet. Sent checklists are still kept here under Sent.</p>
        )}
      </div>

      <ul className="mt-4 divide-y divide-black/[0.06] dark:divide-white/10">
        {checklists.map((c) => (
          <li key={c.slug} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-[#1d1d1f] dark:text-white">{c.name}</span>
                {!c.active && <Badge tone="grey">Hidden</Badge>}
              </div>
              <p className="text-[13px] text-[#6e6e73] dark:text-white/55">
                {tasks(c)} tasks in {c.phases.length} parts
                {c.counts.length ? ` · asks for ${c.counts.join(", ")}` : ""}
                {c.rotaMatch.length ? ` · rota: ${c.rotaMatch.join(", ")}` : " · not linked to a rota"}
              </p>
            </div>
            <button type="button" className={ghostBtn} onClick={() => onEdit(c)}>
              Edit
            </button>
          </li>
        ))}
        {checklists.length === 0 && <li className="py-3 text-sm text-[#6e6e73]">No checklists yet.</li>}
      </ul>
    </section>
  );
}

function Editor({ initial, isNew, teams, onClose, onSaved }: { initial: Checklist; isNew: boolean; teams: Team[]; onClose: () => void; onSaved: (c: Checklist) => void }) {
  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [teamSlug, setTeamSlug] = useState(initial.teamSlug);
  const [active, setActive] = useState(initial.active);
  const [rota, setRota] = useState(initial.rotaMatch.join(", "));
  const [counts, setCounts] = useState(initial.counts.join("\n"));
  const [phases, setPhases] = useState(initial.phases.map((p) => ({ name: p.name, text: p.items.join("\n") })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoSlug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

  async function save() {
    setBusy(true);
    setError(null);
    const body = {
      slug: isNew ? slug || autoSlug(name) : initial.slug,
      teamSlug,
      name: name.trim(),
      sort: initial.sort,
      active,
      rotaMatch: list(rota),
      phases: phases.map((p) => ({ name: p.name.trim(), items: lines(p.text) })).filter((p) => p.name || p.items.length),
      counts: lines(counts),
    };
    const res = isNew ? await adminSend<Checklist>("POST", "/checklists", body) : await adminSend<Checklist>("PATCH", `/checklists/${initial.slug}`, body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onSaved(res.data);
  }

  return (
    <Modal title={isNew ? "Add a checklist" : `Edit ${initial.name}`} onClose={onClose} size="lg">
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="cl-name">Name</label>
            <input id="cl-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Sound" />
          </div>
          <div>
            <label className={labelClass} htmlFor="cl-team">Team</label>
            <select id="cl-team" className={inputClass} value={teamSlug} onChange={(e) => setTeamSlug(e.target.value)}>
              {teams.map((t) => (
                <option key={t.slug} value={t.slug}>{t.name}</option>
              ))}
            </select>
          </div>
          {isNew && (
            <div>
              <label className={labelClass} htmlFor="cl-slug">Short name (can&apos;t be changed later)</label>
              <input id="cl-slug" className={inputClass} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={autoSlug(name) || "sound"} />
            </div>
          )}
          <div className={isNew ? "" : "sm:col-span-2"}>
            <label className={labelClass} htmlFor="cl-rota">ChurchSuite rota names</label>
            <input id="cl-rota" className={inputClass} value={rota} onChange={(e) => setRota(e.target.value)} placeholder="Sound, Sound desk" />
            <p className="mt-1 text-[12px] text-[#6e6e73] dark:text-white/50">
              Rota roles, rotas or ministries in ChurchSuite that mean this checklist, separated by commas. People serving in them see it at the top of the Church tab.
            </p>
          </div>
        </div>

        <Toggle checked={active} onChange={setActive} label="Show in the app" />

        <div className="space-y-4">
          {phases.map((p, i) => (
            <div key={i} className="rounded-xl border border-black/[0.08] p-4 dark:border-white/10">
              <div className="mb-2 flex items-center gap-2">
                <input
                  aria-label={`Part ${i + 1} name`}
                  className={`${inputClass} flex-1 font-medium`}
                  value={p.name}
                  onChange={(e) => setPhases((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <button type="button" className={ghostBtn} onClick={() => setPhases((all) => all.filter((_, j) => j !== i))} disabled={phases.length === 1}>
                  Remove part
                </button>
              </div>
              <label className={labelClass} htmlFor={`cl-items-${i}`}>Tasks, one per line</label>
              <textarea
                id={`cl-items-${i}`}
                className={`${inputClass} min-h-40 font-[inherit]`}
                value={p.text}
                onChange={(e) => setPhases((all) => all.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              />
            </div>
          ))}
          {phases.length < 8 && (
            <button type="button" className={ghostBtn} onClick={() => setPhases((all) => [...all, { name: "", text: "" }])}>
              Add a part
            </button>
          )}
        </div>

        <div>
          <label className={labelClass} htmlFor="cl-counts">Numbers to ask for when sending, one per line (optional)</label>
          <textarea id="cl-counts" className={`${inputClass} min-h-20`} value={counts} onChange={(e) => setCounts(e.target.value)} placeholder="Attendance" />
        </div>

        <ErrorNote>{error}</ErrorNote>
        <div className="flex justify-end gap-2">
          <button type="button" className={ghostBtn} onClick={onClose}>Cancel</button>
          <button type="button" className={primaryBtn} onClick={save} disabled={busy || !name.trim()}>
            {busy ? "Saving" : "Save"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function SentList({ sent }: { sent: Sent[] }) {
  const [filter, setFilter] = useState("all");
  const names = [...new Set(sent.map((s) => s.checklistName))].sort();
  const shown = filter === "all" ? sent : sent.filter((s) => s.checklistName === filter);

  if (!sent.length) {
    return <EmptyState icon="checklist" title="Nothing sent yet" hint="Checklists sent from the app's Church tab appear here, and are emailed to the team's leaders." />;
  }
  return (
    <div className="space-y-3">
      <div className="max-w-xs">
        <label className={labelClass} htmlFor="sent-filter">Checklist</label>
        <select id="sent-filter" className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All checklists</option>
          {names.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <ul className="space-y-3">
        {shown.map((s) => (
          <li key={s.id} className={`${cardClass} p-5 [overflow-wrap:anywhere]`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[#1d1d1f] dark:text-white">{s.checklistName}</span>
              <span className="text-sm text-[#6e6e73] dark:text-white/55">
                {s.teamName} · {day(s.serviceDate)} · {s.memberName ?? "Former member"} · sent {formatDate(s.createdAt)}
              </span>
              <Badge tone={s.notDone.length ? "orange" : "green"}>
                {s.done.length} of {s.done.length + s.notDone.length} done
              </Badge>
              {s.emailedTo === 0 && <Badge tone="grey">Not emailed</Badge>}
            </div>
            {s.servedWith.length > 0 && <p className="mt-1 text-sm text-[#6e6e73] dark:text-white/55">With {s.servedWith.join(", ")}</p>}
            {s.notDone.length > 0 && (
              <div className="mt-3">
                <p className="text-[13px] font-semibold text-[#b25000]">Not done</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-[#1d1d1f] dark:text-white/85">
                  {s.notDone.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {Object.entries(s.counts).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[13px] text-[#6e6e73] dark:text-white/55">{k}</dt>
                  <dd className="text-[#1d1d1f] dark:text-white">{v}</dd>
                </div>
              ))}
              {[
                ["What went well", s.wentWell],
                ["What didn't go so well", s.notWell],
                ["Improvements or repairs", s.improvements],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="sm:col-span-2">
                    <dt className="text-[13px] text-[#6e6e73] dark:text-white/55">{k}</dt>
                    <dd className="whitespace-pre-wrap text-[#1d1d1f] dark:text-white">{v}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
