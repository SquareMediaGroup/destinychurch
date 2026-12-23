import { ADDRESS_ONE_LINE, CHURCH_NAME, SCHEDULE } from "@/lib/churchInfo";
import { nextSundayService } from "@/lib/serviceTimes";

// GET /api/app/v1/sunday/ics — the next Sunday service as a calendar file, for
// "Add to calendar" on Destiny One's Church tab. Public: it's on the website.

export const dynamic = "force-dynamic";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const text = (s: string) => s.replace(/([\\;,])/g, "\\$1");

export async function GET() {
  const start = nextSundayService();
  const end = new Date(start.getTime() + SCHEDULE.mainServiceDurationMinutes * 60_000);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Destiny Church//Destiny One//EN",
    "BEGIN:VEVENT",
    `UID:sunday-${stamp(start)}@destinytees.uk`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`Sunday service, ${CHURCH_NAME}`)}`,
    `LOCATION:${text(ADDRESS_ONE_LINE)}`,
    `DESCRIPTION:${text(`Doors ${SCHEDULE.doorsOpen}. Prayer ${SCHEDULE.prayerServiceStart}. Kids check-in ${SCHEDULE.kidsCheckIn}.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="sunday.ics"', "Cache-Control": "no-store" },
  });
}
