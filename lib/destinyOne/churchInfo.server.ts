// Destiny One — ministries, the team, visiting and courses for the Church tab.
// Nothing is written here: it all comes from the website's own sources
// (lib/churchInfo, lib/ministries, lib/team, the course dates in Admin), so the app can't drift from it.

import "server-only";
import { D1_FORMS, type D1ChurchInfo } from "@destiny/shared";
import { getNextAlphaSession } from "@/lib/alphaSession";
import { absolute } from "@/lib/appApi";
import { ADDRESS, ADDRESS_ONE_LINE, EMAIL, PHONE, SCHEDULE } from "@/lib/churchInfo";
import { ministriesFor } from "@/lib/ministries";
import { TEAM } from "@/lib/team";
import { createServiceClient } from "@/utils/supabase/service";

const PHOTOS: Record<string, string> = {
  kids: "/img/photos/Kids-Church-Sunday.webp",
  youth: "/img/photos/EHAP_Youth.webp",
  "young-adults": "/img/photos/YA1.webp",
  prayer: "/img/photos/Prayer1.webp",
};

const COURSES = [
  { id: "alpha", type: "alpha", title: "Alpha", summary: "Explore life, faith and meaning, with food and time to talk.", path: "/alpha" },
  { id: "bible-course", type: "bible_course", title: "The Bible Course", summary: "See how the whole Bible fits together.", path: "/bible-course" },
  { id: "cap-money", type: "cap", title: "CAP Money", summary: "Free, friendly help to budget and save.", path: "/cap-money" },
  { id: "twelvetwo", type: "recovery", title: "Destiny 12:2", summary: "A 12-step Christian recovery course.", path: "/twelvetwo" },
];

/** ChurchSuite's sign-up for each course's next date. A course with none open, or a failed read, has no entry. */
async function courseSignups(): Promise<Map<string, string>> {
  const { data, error } = await createServiceClient()
    .from("alpha_events")
    .select("type, start_date, signup_url, frequency, custom_interval_days")
    .eq("active", true)
    .in("type", COURSES.map((c) => c.type));
  if (error) console.error("⚠️ Destiny One course sign-ups unavailable:", error.message);
  const rows = (data ?? [])
    .map((r) => ({ type: r.type as string, url: r.signup_url as string | null, next: getNextAlphaSession(r.start_date, r.frequency, r.custom_interval_days) }))
    .filter((r) => r.url?.startsWith("https://") && !r.next.isPast)
    .sort((a, b) => b.next.date.getTime() - a.next.date.getTime());
  // Soonest last, so it's the one kept.
  return new Map(rows.map((r) => [r.type, r.url!]));
}

export async function churchInfo(): Promise<D1ChurchInfo> {
  const signups = await courseSignups();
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
    courses: COURSES.map(({ path, type, ...c }) => ({ ...c, webUrl: absolute(path), signupUrl: signups.get(type) ?? null })),
    forms: D1_FORMS,
    photos: { sunday: absolute("/img/photos/WorshipMoment1.webp"), groups: absolute("/img/photos/ConnectGroups.webp") },
  };
}
