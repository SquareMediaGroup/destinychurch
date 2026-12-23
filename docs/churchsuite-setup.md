# ChurchSuite setup (Destiny One)

Everything is built. ChurchSuite needs **one OAuth App**, and its Client Identifier and Client Secret go into Vercel. That's it. The rest has defaults.

## 1. Create the OAuth App in ChurchSuite (about 3 minutes)

You need to be a ChurchSuite Administrator.

1. In ChurchSuite (destinytees.churchsuite.com), go to **Account > OAuth Apps** and add an app.
2. Name: `Destiny One`.
3. Redirect URL, exactly:
   `https://<website domain>/api/app/v1/one/auth/churchsuite/callback`
   (Destiny Admin > Destiny One > App settings > ChurchSuite > Check connection shows the exact URL for the live site.)
4. Save. On the app's page, choose **Add secret**, name it `Vercel`, confirm your password.
5. Copy the **Client Identifier** and **Client Secret**. The secret is shown once.

If the form asks for scopes or access, allow: Address Book (read and write), Children (read), Calendar (read and write), Small Groups (read and write), Rotas (read), Planning (read), and OpenID (openid, profile, email).

## 2. Put them in Vercel

Vercel > the website project > Settings > Environment Variables (Production and Preview):

| Name | Value |
|---|---|
| `CHURCHSUITE_CLIENT_ID` | the Client Identifier |
| `CHURCHSUITE_CLIENT_SECRET` | the Client Secret |

`DESTINY_ONE_SECRET` must already be set (it is, if Destiny One sign-in works today). Redeploy.

Don't paste the secret into a chat. If you'd rather Claude adds it to Vercel, say so and it can be done without the value passing through the thread.

## 3. Check it

Destiny Admin > Destiny One > App settings > **Check connection**. It should say "API: Working" and list the granted scopes.

## What changes once it's on

- The app's welcome screen leads with **Sign in with ChurchSuite** (members and under-18s with a My ChurchSuite login).
- **Email sign-in (code or password) is only for Destiny Admin users.** Other people get no code.
- People who used to sign in by email keep their account when they first use ChurchSuite, if the email on their ChurchSuite record is theirs alone. Where a family shares an email, each ChurchSuite person gets their own account.
- Members with an active ChurchSuite record are let in straight away (`CHURCHSUITE_AUTO_APPROVE=all`). Set it to `adults` or `none` to keep approving people by hand.

## Team checklists: "You're serving today"

The Church tab's team checklists read the **Rotas** module (read-only) to show each person their rota slot this week. That uses its own token with the scope `rotas.read`, so if the OAuth App or the account doesn't have Rotas, only this part stops and everyone gets the plain team list instead. Nothing to set unless you want different scopes (`CHURCHSUITE_ROTA_SCOPES`).

A person's rota slot opens a checklist when one of the checklist's **ChurchSuite rota names** (Admin > Destiny One > Team checklists > Edit) matches their rota role, the rota's name, or the ministry's name, in that order, ignoring capitals. The app needs the person's account to be linked to ChurchSuite (they signed in with ChurchSuite, or an admin linked them).

## Dates away

In **My serving**, people can say when they're away (a day, or a range for a holiday). It's saved in ChurchSuite as rota unavailability, where rota leaders see it when they plan.

- Allow the scope **`rotas.write`** on the OAuth App. It's asked for with a token of its own, so until it's allowed only this stops: the app shows the dates and asks people to tell their team leader.
- Saving never takes someone off a rota. The app warns them if they're already on it that day.

## Connect Groups

The app lists the groups in Small Groups that are visible on your ChurchSuite embed. For each one, what's filled in is what shows:

- **Sign-up switched on**: people can ask to join in the app. The request is a pending member until the leader accepts it. Without it, the app opens the Connect Group sign up form.
- **Sign-up limit**: shows how many spaces are left, and closes the group when it's full.
- **Day, time and location name**: used for the Daytime and Evening buttons, and shown on the card. The address only shows to people in the group.

A leader can link a chat to one of these groups. Its **active** members in ChurchSuite can then join the chat from the group's page; pending ones can't until the leader accepts them. Only groups on the embed can be linked.

## Service plans and songs

The Church tab reads the **Planning** module (read-only):

- People on the rota this week get a **Service plan** row: the running order, times, who's down for each part, notes per team, and each song's key and tempo. Only people on the rota for that day can open it.
- Everyone gets **Songs from Sunday** once the service is over (two hours after its start time), with Spotify links where the song has one.

It uses its own token with the scope `planning.read`, so without it only these two parts are hidden. Check connection shows whether Rotas and Service plans can be read, and whether dates away can be saved.

For it to work well in ChurchSuite:

- **Publish** the plan. Drafts never show in the app.
- Give the plan the right date and start time.
- Name note categories the same as the rota role, rota or ministry ("Sound", "Lights"): that's how the app marks someone's own team's notes.
- Link songs to Spotify on the song's arrangement.

Changes to a plan reach the app within about 5 minutes; rota changes within 10. Lyrics, chord charts and surnames are never sent to the app.

## Optional: new people with no ChurchSuite login

Default: "New to Destiny Church?" opens the church's I'm New form, and the welcome team sends a My ChurchSuite invite as usual.

To make it automatic:

1. In ChurchSuite, Address Book > Flows: make (or pick) a flow, e.g. "Destiny One welcome". On its first stage add the action **Send My ChurchSuite invite**.
2. Note the flow's id and that stage's id (they're in the address bar when you open them).
3. In Vercel set `CHURCHSUITE_WELCOME_FLOW_ID` and `CHURCHSUITE_WELCOME_FLOW_STAGE_ID`, redeploy.

Then the app asks for name, email and date of birth, creates the contact (or finds them by email), and adds them to the flow. ChurchSuite emails the invite; they set a password and come back to Sign in with ChurchSuite.

## All settings

| Variable | Default | What it does |
|---|---|---|
| `CHURCHSUITE_CLIENT_ID` / `_SECRET` | none | The OAuth App. Turns everything on |
| `CHURCHSUITE_OAUTH_CLIENT_ID` / `_SECRET` | the pair above | A separate app just for sign-in, if you ever want one |
| `CHURCHSUITE_SCOPES` | addressbook.read/write, children.read, calendar.read/write, smallgroups.read/write | API access the server asks for |
| `CHURCHSUITE_ROTA_SCOPES` | `rotas.read` | Scopes for the separate rota token (team checklists) |
| `CHURCHSUITE_ROTA_WRITE_SCOPES` | `rotas.write` | Scopes for the separate token that saves dates away |
| `CHURCHSUITE_PLANNING_SCOPES` | `planning.read` | Scopes for the separate Planning token (service plans and songs) |
| `CHURCHSUITE_SIGNIN_SCOPES` | `openid profile email` | Sign-in scopes |
| `CHURCHSUITE_ACCOUNT` | `destinytees` | The ChurchSuite account name |
| `CHURCHSUITE_AUTO_APPROVE` | `all` | `all`, `adults` or `none` |
| `D1_EMAIL_SIGN_IN` | `admins` once ChurchSuite is on | `admins` or `everyone` |
| `CHURCHSUITE_WELCOME_FLOW_ID` / `_STAGE_ID` | none | Newcomer flow (above) |
| `CHURCHSUITE_NEW_CONTACT_SITE_IDS` | all sites | Comma list of site ids for new contacts |
| `CHURCHSUITE_LOGIN_EMAIL_DOMAIN` | `members.destinytees.uk` | Placeholder emails for accounts that only sign in through ChurchSuite |
| `D1_REQUESTS_EMAIL` | the church office address | Who gets messages from the Church tab's Contact us, and interest in a course with no date open. Comma list. Baptism, prayer, serving and so on open their own ChurchSuite forms |
| `D1_JOIN_URL` | the I'm New form | Where "New to Destiny Church?" goes without a flow |
