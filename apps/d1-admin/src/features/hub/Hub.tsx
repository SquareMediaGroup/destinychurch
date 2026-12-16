// An area whose sections still live on the website: each one, what it's for,
// and a click to open it in the browser.

import { Icon } from "@/components/Icon";
import { Empty, PageHeader } from "@/components/ui";
import { AREA_LABELS, HUBS, HUB_ABOUT, openSite, visible } from "@/lib/areas";
import type { HubArea } from "@/lib/nav";
import { useReady } from "@/lib/session";

export function Hub({ area }: { area: HubArea }) {
  const { roles } = useReady();
  const sections = visible(HUBS[area], roles);
  return (
    <>
      <PageHeader title={AREA_LABELS[area].label} sub={HUB_ABOUT[area]} />
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <div className="page-body" style={{ maxWidth: 980, gap: 24 }}>
          <p className="note">These open on the website in your browser{area === "church" ? "." : ", where you may need to sign in."}</p>
          {sections.map((s, i) => (
            <section key={s.label ?? i} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {s.label && <h2 style={{ fontSize: 15, fontWeight: 700 }}>{s.label}</h2>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
                {s.items.map((item) => (
                  <button key={item.path} className="tile" onClick={() => openSite(item.path)}>
                    <span className="need-icon"><Icon name={item.icon} /></span>
                    <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{item.label}</span>
                      <span className="subtle" style={{ fontSize: 12 }}>{item.about}</span>
                    </span>
                    <Icon name="arrowUpRight" size={14} color="var(--subtle)" label="Opens in your browser" />
                  </button>
                ))}
              </div>
            </section>
          ))}
          {sections.length === 0 && <Empty title="Not available" sub="Your role doesn't include this area." />}
        </div>
      </div>
    </>
  );
}
