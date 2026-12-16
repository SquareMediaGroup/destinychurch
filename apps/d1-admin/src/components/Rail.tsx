// The rail down the left: the areas this person can use, then search and
// their account. A dot means something in that area is waiting.

import type { AdminWhoami } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ui";
import { AREA_LABELS, HUBS, areasFor, visible } from "@/lib/areas";
import { areaOf, nav, useNav, type Area } from "@/lib/nav";
import { useReady } from "@/lib/session";
import { useWaiting } from "@/lib/waiting";

function open(area: Area, roles: AdminWhoami) {
  if (area === "today") nav.openToday();
  else if (area === "messages") nav.openMessages();
  else if (area === "admin") nav.openAdminHome();
  else nav.openArea(area, visible(HUBS[area], roles)[0].items[0].path);
}

export function Rail() {
  const { me, roles, chat } = useReady();
  const { view } = useNav();
  const waiting = useWaiting();
  const current = areaOf(view);
  const dots: Partial<Record<Area, boolean>> = {
    today: waiting.notices > 0,
    messages: waiting.unreadChats > 0,
    store: waiting.orders > 0,
    team: waiting.unclaimed + waiting.leave > 0,
    admin: waiting.reports + waiting.requests + waiting.paused.length > 0,
  };

  return (
    <nav aria-label="Areas" className="rail">
      <div className="drag" data-tauri-drag-region style={{ height: 52, width: "100%", flex: "none" }} />
      {areasFor(roles, chat).map((area) => (
        <button key={area} className="rail-item" aria-current={area === current ? "page" : undefined} onClick={() => open(area, roles)}>
          <Icon name={AREA_LABELS[area].icon} size={20} stroke={area === current ? 2 : 1.8} />
          <span>{AREA_LABELS[area].label}</span>
          {dots[area] && <span className="rail-dot" role="img" aria-label="Something is waiting" />}
        </button>
      ))}
      <div className="drag" data-tauri-drag-region style={{ flex: 1, width: "100%" }} />
      <button className="ib" aria-label="Search everything" title="Search everything (Cmd K)" onClick={() => nav.openSheet({ kind: "palette" })} style={{ width: 44, height: 40 }}>
        <Icon name="search" size={19} />
      </button>
      <button className="ib" aria-label="Settings and account" title={`${me.displayName}: settings`} onClick={() => nav.openSheet({ kind: "settings" })} style={{ width: 42, height: 42, borderRadius: 21 }}>
        <Avatar name={me.displayName} size={34} url={me.avatarUrl} />
      </button>
    </nav>
  );
}
