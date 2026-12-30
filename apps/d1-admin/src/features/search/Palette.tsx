// Search everything (Cmd K): pages, things to do, what's on the website, and
// chats and messages. The website leaves out anything this person's role can't
// open, and never returns HR or safeguarding records.

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { ErrorNote } from "@/components/ui";
import { ADMIN_SECTIONS, AREA_LABELS, HUBS, openSite, placeFor, visible } from "@/lib/areas";
import { allGroups, useAssistant, useCommunities, useSearch } from "@/lib/chat";
import { useChatLocks } from "@/lib/locks";
import { nav, type HubArea } from "@/lib/nav";
import { useReady } from "@/lib/session";
import { useSite } from "@/lib/site";

interface Hit {
  key: string;
  icon: IconName;
  title: string;
  sub?: string;
  area: string;
  open: () => void;
}

const DO: { title: string; icon: IconName; path: string; words: string }[] = [
  { title: "Put a banner on the website", icon: "megaphone", path: "/admin/banner", words: "banner announcement notice publish" },
  { title: "Put up a popup", icon: "megaphone", path: "/admin/popup", words: "popup announcement" },
  { title: "Write a post", icon: "page", path: "/admin/posts?open=new", words: "new post page write article" },
  { title: "Add a product", icon: "box", path: "/admin/store?open=new", words: "new product shop add" },
  { title: "Ask for a design", icon: "pencil", path: "/admin/design?open=new", words: "new design ticket poster graphic" },
  { title: "Make a short link", icon: "redirect", path: "/admin/redirects?open=new", words: "new redirect short link" },
];

export function Palette() {
  const { roles, chat } = useReady();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const q = useDeferredValue(query.trim().toLowerCase());
  const long = q.length >= 2;
  const site = useSite<{ hits: { id: string; section: string; title: string; subtitle?: string; href: string }[] }>(long ? `search?q=${encodeURIComponent(q)}` : null);
  const messages = useSearch(chat && long ? q : "");
  const communities = useCommunities();
  const assistant = useAssistant();
  const locks = useChatLocks();

  const pages: Hit[] = [
    ...(Object.keys(HUBS) as HubArea[]).flatMap((area) => visible(HUBS[area], roles).flatMap((s) => s.items.map((i) => ({ key: i.path, icon: i.icon, title: i.label, area: AREA_LABELS[area].label, open: () => nav.openSite(area, i.path) })))),
    ...visible(ADMIN_SECTIONS, roles).flatMap((s) => s.items.map((i) => ({ key: i.path ?? i.page!, icon: i.icon, title: i.label, area: s.label ?? "Admin", open: () => (i.page ? nav.openAdmin(i.page) : nav.openSite("admin", i.path!)) }))),
  ];
  const words = q.split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const allowed = new Set(pages.map((p) => p.key));
  const groups: [string, Hit[]][] = [];
  if (!q) groups.push(["Go to", pages.slice(0, 8)]);
  else {
    groups.push(["Best match", [
      ...pages.filter((p) => has(`${p.title} ${p.area}`)),
      ...(chat ? allGroups(communities.data).filter((g) => has(g.name)).map((g) => ({ key: g.id, icon: "chat" as const, title: g.name, area: "Messages", open: () => nav.openGroup(g.id) })) : []),
    ].slice(0, 5)]);
    groups.push(["Do", DO.filter((d) => { const p = placeFor(d.path); return has(`${d.title} ${d.words}`) && p?.kind === "site" && allowed.has(p.path); }).map((d) => ({ key: d.title, icon: d.icon, title: d.title, area: "", open: () => openSite(d.path) }))]);
    groups.push(["Found in the website", (site.data?.hits ?? []).slice(0, 8).map((h) => {
      const p = placeFor(h.href);
      return { key: h.id, icon: pages.find((x) => p?.kind === "site" && x.key === p.path)?.icon ?? ("page" as const), title: h.title, sub: h.subtitle, area: h.section, open: () => openSite(h.href) };
    })]);
    groups.push(["Messages", (messages.data ?? []).filter((m) => !locks.hidden(m.groupId)).slice(0, 5).map((m) => ({ key: `m${m.id}`, icon: "chat" as const, title: m.body, sub: m.mine ? "You" : m.sender?.displayName, area: m.groupName, open: () => nav.openGroup(m.groupId) }))]);
    const ai = assistant.data?.id;
    if (ai) groups.push(["Ask", [{ key: "ask", icon: "sparkle", title: `Ask DestinyAI “${query.trim()}”`, sub: "Opens your chat with it, with the question ready to send", area: "", open: () => { sessionStorage.setItem("d1admin.ask", query.trim()); nav.openGroup(ai); } }]]);
  }
  const shown = groups.filter(([, hits]) => hits.length > 0);
  const flat = shown.flatMap(([, hits]) => hits);
  const pick = Math.min(at, Math.max(0, flat.length - 1));

  useEffect(() => void input.current?.focus(), []);
  // `void`: newer engines return a promise here, which React would take for a clean-up.
  useEffect(() => void box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }), [pick]);
  const run = (hit: Hit | undefined) => {
    if (!hit) return;
    nav.closeSheet();
    hit.open();
  };
  const searching = long && (site.isLoading || (chat && messages.isLoading));

  return (
    <div className="scrim" style={{ position: "fixed", inset: 0, zIndex: 20, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "88px 16px 16px" }} onMouseDown={(e) => { if (e.target === e.currentTarget) nav.closeSheet(); }}>
      <div role="dialog" aria-modal="true" aria-label="Search everything" style={{ width: "100%", maxWidth: 680, maxHeight: "100%", display: "flex", flexDirection: "column", borderRadius: 16, overflow: "hidden", background: "var(--sheet)", boxShadow: "var(--glass-shadow), 0 0 0 0.5px var(--sep)" }}>
        <div style={{ height: 62, flex: "none", display: "flex", alignItems: "center", gap: 14, padding: "0 20px", borderBottom: "0.5px solid var(--sep)" }}>
          <Icon name="search" size={21} color="var(--subtle)" />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={flat[pick] ? `hit-${flat[pick].key}` : undefined}
            aria-label="Search everything"
            placeholder="Search or ask"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") nav.closeSheet();
              else if (e.key === "Enter") run(flat[pick]);
              else if (e.key === "Tab") e.preventDefault();
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (flat.length) setAt((pick + (e.key === "ArrowDown" ? 1 : flat.length - 1)) % flat.length);
              }
            }}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: "transparent", fontSize: 20 }}
          />
        </div>
        <div ref={box} id="palette-list" role="listbox" aria-label="Results" className="scroll" style={{ flex: 1, minHeight: 0, padding: "8px 10px" }}>
          {shown.map(([label, hits]) => (
            <div key={label} role="group" aria-label={label}>
              <div className="subtle" style={{ fontSize: 11, fontWeight: 600, padding: "10px 10px 5px" }}>{label}</div>
              {hits.map((h) => {
                const on = flat[pick] === h;
                return (
                  <div key={h.key} id={`hit-${h.key}`} role="option" aria-selected={on} onMouseMove={() => setAt(flat.indexOf(h))} onClick={() => run(h)} style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", borderRadius: 10, cursor: "pointer", background: on ? "var(--sel)" : undefined }}>
                    <span className="need-icon" style={{ width: 32, height: 32, borderRadius: 8 }}><Icon name={h.icon} size={16} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span className="ellipsis" style={{ display: "block", fontSize: 14, fontWeight: 500 }}>{h.title}</span>
                      {h.sub && <span className="subtle ellipsis" style={{ display: "block", fontSize: 12 }}>{h.sub}</span>}
                    </span>
                    <span className="subtle" style={{ fontSize: 12 }}>{h.area}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {searching && <p className="subtle" style={{ padding: 10 }}>Searching…</p>}
          {site.error && <div style={{ padding: 10 }}><ErrorNote error={site.error} /></div>}
          {long && !searching && !site.error && flat.length === 0 && <p className="subtle" style={{ padding: 10 }}>Nothing matches. Try a different word.</p>}
        </div>
        <div className="subtle" style={{ flex: "none", padding: "11px 20px", fontSize: 12, borderTop: "0.5px solid var(--sep)" }}>Only shows what your role can open. HR and safeguarding records never appear here.</div>
      </div>
    </div>
  );
}
