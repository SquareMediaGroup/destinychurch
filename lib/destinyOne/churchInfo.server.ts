// Destiny One — ministries, the team, visiting and courses for the Church tab.
// Nothing is written here: it all comes from the website's own sources
// (lib/churchInfo, lib/ministries, lib/team), so the app can't drift from it.

import "server-only";
import type { D1ChurchInfo } from "@destiny/shared";
import { absolute } from "@/lib/appApi";
import { ADDRESS, ADDRESS_ONE_LINE, EMAIL, PHONE, SCHEDULE } from "@/lib/churchInfo";
import { ministriesFor } from "@/lib/ministries";
import { TEAM } from "@/lib/team";

const PHOTOS: Record<string, string> = {
  kids: "/img/photos/Kids-Church-Sunday.webp",
  youth: "/img/photos/EHAP_Youth.webp",
  "young-adults": "/img/photos/YA1.webp",
  prayer: "/img/photos/Prayer1.webp",
};

const COURSES = [
  { id: "alpha", title: "Alpha", summary: "Explore life, faith and meaning, with food and time to talk.", path: "/alpha" },
  { id: "bible-course", title: "The Bible Course", summary: "See how the whole Bible fits together.", path: "/bible-course" },
  { id: "cap-money", title: "CAP Money", summary: "Free, friendly help to budget and save.", path: "/cap-money" },
  { id: "twelvetwo", title: "Destiny 12:2", summary: "A 12-step Christian recovery course.", path: "/twelvetwo" },
];

const SERVE_TEAMS = [
  "Kids", "Prayer", "Connect Groups", "Hospitality", "Production", "Social Media & Photography",
  "Outreach & Missions", "Administration", "Decoration", "Building Maintenance", "Alpha hosting",
];

export function churchInfo(): D1ChurchInfo {
  return {
    venue: ADDRESS.venue,
    street: ADDRESS.street,
    address: ADDRESS_ONE_LINE,
    phone: PHONE.display,
    email: EMAIL,
    sunday: [
      { time: SCHEDULE.doorsOpen, label: "Doors open" },
      { time: SCHEDULE.prayerServiceStart, label: "Prayer service" },
      { time: SCHEDULE.kidsCheckIn, label: "Kids check-in" },
      { time: SCHEDULE.mainServiceStart, label: `Main service, until ${SCHEDULE.mainServiceEnd}` },
    ],
    goodToKnow: ["Free on-site parking", "Step-free access and accessible toilets", "BSL interpretation and a hearing loop", "No dress code. Come as you are"],
    ministries: ministriesFor("ministry").map((m) => ({
      id: m.id,
      title: m.title,
      who: m.eyebrow ?? "",
      summary: m.summary ?? "",
      when: m.facts?.find((f) => f.label === "When")?.value ?? null,
      imageUrl: PHOTOS[m.id] ? absolute(PHOTOS[m.id]) : null,
      ledBy: m.facts?.find((f) => f.label === "Led by")?.value ?? null,
    })),
    team: TEAM.map((p) => ({ id: p.id, name: p.name, role: p.role, photoUrl: p.photo ? absolute(p.photo) : null, bio: p.bio ?? null })),
    courses: COURSES.map(({ path, ...c }) => ({ ...c, webUrl: absolute(path) })),
    serveTeams: SERVE_TEAMS,
    photos: { sunday: absolute("/img/photos/WorshipMoment1.webp"), groups: absolute("/img/photos/ConnectGroups.webp") },
  };
}
