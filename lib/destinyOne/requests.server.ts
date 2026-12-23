// Destiny One — messages from the Church tab with no ChurchSuite form of their
// own: contacting the office, and interest in a course with no date open yet.
// Everything else opens the church's ChurchSuite form (D1_FORMS).
//
// Each is emailed to the church office (D1_REQUESTS_EMAIL, else the office
// address on the website). Nothing is stored here, and the person is told if the
// email didn't go.

import "server-only";
import type { D1RequestInput, D1RequestKind } from "@destiny/shared";
import { EMAIL } from "@/lib/churchInfo";
import type { Caller } from "@/lib/destinyOne/auth.server";
import { sendEmailCard } from "@/lib/emailCard";
import { OneError } from "@/lib/destinyOne/http";

const TITLES: Record<D1RequestKind, string> = {
  course: "Join a course",
  contact: "Message for the office",
};

function recipients(): string[] {
  const set = (process.env.D1_REQUESTS_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return set.length ? set : [EMAIL];
}

export async function sendRequest(caller: Caller, input: D1RequestInput): Promise<void> {
  const message = input.message?.trim() ?? "";
  if (input.kind === "contact" && !message) throw new OneError("invalid", "Please write a few words first.");
  const title = TITLES[input.kind];
  const name = caller.member.display_name;
  const rows: [string, string][] = [
    ["Name", name],
    ["Email", caller.user.email ?? "Not known"],
    ...(caller.user.phone ? ([["Phone", caller.user.phone]] as [string, string][]) : []),
    ...(caller.policy.isAdult ? [] : ([["Age", "Under 18, or age not known. Please follow the safeguarding policy when replying."]] as [string, string][])),
    ...(input.about ? ([["About", input.about]] as [string, string][]) : []),
    ["Message", message || "No message"],
  ];
  const sent = await sendEmailCard({
    to: recipients(),
    subject: `${title}: ${name}`,
    badge: "Destiny One",
    heading: title,
    intro: `${name} sent this from the Church tab in Destiny One. Please reply to them directly.`,
    rows,
  }).catch((err) => {
    console.error("⚠️ Destiny One request email failed:", err);
    return false;
  });
  if (!sent) throw new OneError("unavailable", "We couldn't send that. Please try again, or call the church office.");
}
