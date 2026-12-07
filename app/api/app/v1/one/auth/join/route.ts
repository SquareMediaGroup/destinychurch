import { createHash } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { UNDER_MINIMUM_AGE_MESSAGE, isUnderMinimumAge, todayInLondon } from "@destiny/shared";
import { clientIp } from "@/lib/rateLimit";
import { pickByEmail } from "@/lib/destinyOne/churchsuite";
import {
  addContactToFlow,
  churchSuiteConfigured,
  churchSuiteOrigin,
  createContact,
  findPeopleByEmail,
  joinUrl,
  welcomeFlow,
} from "@/lib/destinyOne/churchsuite.server";
import { OneError, limit, oneJson, oneRoute, readBody } from "@/lib/destinyOne/http";

// POST /api/app/v1/one/auth/join  { firstName, lastName, email, dateOfBirth }   (no sign-in needed)
//
// "New to Destiny Church?" on the welcome screen, for someone with no My
// ChurchSuite login yet. Destiny One signs members in with ChurchSuite, and
// ChurchSuite's API can't send a My ChurchSuite invite itself, so:
//
//   1. find them in the Address Book by exact email, or create a contact
//      with only what they typed (no phone, no address), then
//   2. add the contact to the welcome flow (CHURCHSUITE_WELCOME_FLOW_ID at
//      CHURCHSUITE_WELCOME_FLOW_STAGE_ID). That stage's action in ChurchSuite
//      sends the My ChurchSuite invite, and it lands on the welcome team's
//      list like any other newcomer.
//
// They set up their login from the invite email, come back and sign in with
// ChurchSuite. A Destiny One Admin still approves them unless
// CHURCHSUITE_AUTO_APPROVE says otherwise.
//
// Shared email (family) or a match in the Children module: nothing is changed
// automatically, the welcome team sorts it out. The answer is the same in
// every case and the work happens after it (`after()`), so this never tells a
// stranger whether an email is known to the church.
//
// Without the welcome flow configured, the answer is { mode: "link", url }:
// the app opens the church's "I'm New" form instead.

export const dynamic = "force-dynamic";

const name = z.string().trim().min(1, "Please enter your name.").max(50);
const schema = z.object({
  firstName: name,
  lastName: name,
  email: z.string().trim().toLowerCase().email("That doesn't look like an email address.").max(100),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth should look like 2008-05-17."),
});

const hashed = (email: string) => createHash("sha256").update(email).digest("hex").slice(0, 32);

export const POST = oneRoute(async (request) => {
  const flow = welcomeFlow();
  if (!flow || !churchSuiteConfigured()) {
    return oneJson({ mode: "link" as const, url: joinUrl(), myChurchSuiteUrl: `${churchSuiteOrigin()}/my` });
  }

  await limit("join-ip", clientIp(request), 5);
  const input = await readBody(request, schema);
  await limit("join-email", hashed(input.email), 2);
  if (isUnderMinimumAge(input.dateOfBirth, todayInLondon())) {
    throw new OneError("invalid", UNDER_MINIMUM_AGE_MESSAGE);
  }

  after(async () => {
    try {
      const pick = pickByEmail(await findPeopleByEmail(input.email), input.email);
      let contactId: number | null = null;
      if (pick.kind === "none") {
        contactId = await createContact(input);
        console.log(`📝 Destiny One join: new ChurchSuite contact ${contactId}`);
      } else if (pick.kind === "match" && pick.person.kind === "contact") {
        contactId = pick.person.id;
      } else {
        console.warn(`⚠️ Destiny One join: email matches ${pick.kind === "ambiguous" ? `${pick.count} records` : "a child record"}; left for the welcome team.`);
        return;
      }
      await addContactToFlow(contactId, flow);
    } catch (err) {
      console.error("⚠️ Destiny One join failed:", err);
    }
  });

  return oneJson({ mode: "flow" as const, url: null, myChurchSuiteUrl: `${churchSuiteOrigin()}/my` });
});
