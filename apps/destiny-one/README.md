# Destiny One

The Destiny Church members' messaging app — communities with department sub-groups, built for
iOS and Android with Expo (SDK 58) and React Native. Liquid Glass on iOS 26+ via
`expo-glass-effect`.

**Status:** every screen built (design variants 1B chat list + 1F conversation), wired to the complete backend. Not yet run on a device.

## The rules (enforced by the server, not this app)

- No one-to-one chats. Groups have at least 3 people.
- Every group has at least 2 verified adults, or it freezes (read-only) and safeguarding is told.
- Only leaders create groups. Real names only. **No phone numbers anywhere.**
- Chats are not end-to-end encrypted and can be reviewed by the safeguarding team — the app must
  say so plainly, and must not show lock icons or "encrypted" badges.

The app should mirror these in the UI (use `canPost`, `canCreateGroup` etc. from
`@destiny/shared`), but never rely on itself to enforce them.

## Setup

```bash
cd apps/destiny-one
npm install
cp .env.example .env.local   # fill in the Supabase URL + publishable key
npx expo start
```

Native modules here (glass effect, secure store, notifications) need a **development build**
rather than Expo Go for full behaviour: `npx expo run:ios` / `run:android`, or
`npx eas-cli@latest build --profile development`.

## Layout

```
src/app/                 Expo Router routes — one per screen in docs/destiny-one-ui-spec.md
src/components/          UI kit (ui.tsx: beam, buttons, fields, cards, dialogs), Icon, GlassSurface,
                         MessageBubble (1F), MessageMenu, Composer, GroupRows (1B)
src/theme/tokens.ts      Light/dark colour tokens from the Claude Design prototype
src/state/               session (me, routing, shared chat list), picker (Add people selection)
src/lib/useConversation  One chat: paging, realtime, optimistic send/retry, uploads, reactions
src/lib/config.ts        EXPO_PUBLIC_* config
src/lib/secureStorage.ts Supabase session in Keychain/Keystore
src/lib/supabase.ts      Auth + Realtime only (never data); one client per account
src/lib/accounts.ts      Accounts signed in on this phone; quick switching
src/lib/api.ts           Typed client for /api/app/v1/one (from @destiny/shared)
src/lib/auth.ts          Email one-time code; Sign in with ChurchSuite (PKCE)
src/lib/realtime.ts      Private d1-group:* / d1-member:* channels
src/lib/push.ts          Push (group name + "Sender: first line"); ask in context, never on launch
```

`@destiny/shared` is linked from `../../packages/shared` (see `metro.config.js`). This app is not
a root npm workspace, on purpose: the website's build never installs React Native.

## Siri shortcuts

"When's the next service in Destiny One", "Start sermon notes in Destiny One" and three more (iPhone only). The Swift is in
`app-intents/`, and changing it needs a new native build. See "Siri shortcuts" in `REPOSITORY_DOCUMENTATION.md`.

## Sign-in flow

1. Email: `requestEmailCode(email)` → `verifyEmailCode(email, code)`; or
   ChurchSuite (staff/leaders): `signInWithChurchSuite()`.
2. Both end in `api.link()`, returning `D1Me`. Anyone with an open invite for that email is let
   straight in. Otherwise route on `me.onboarding`:
   - `request_needed` → access request form → `api.requestAccess({ name, dateOfBirth?, note? })`
   - `request_submitted` → "waiting for approval" (show `me.onboardingMessage`)
   - `invite_only` / `suspended` → show `me.onboardingMessage`
   - `active` → continue
3. If `outstandingConsents` isn't empty, show the notices and call `api.acceptConsents(...)`.
4. Then `api.communities()`, `subscribeToMe(me.id, …)`, and per open group `subscribeToGroup(id, …)`.

People are verified by Destiny staff (invites and approvals in the website admin), not by
ChurchSuite. Sign in with ChurchSuite is an optional extra for staff.

## Several accounts

More than one account can be signed in at once. Double-press the Profile tab to switch to the
last account you used (a banner says who), or hold it (or Profile → Switch account) for the full
list; it asks for Face ID or the passcode unless you used that account in the last minute. Add an
account from Profile → Add account (child or admin account). Hold Send in a chat to send as another
of your accounts (never a child account). Sign in with a password or an emailed code. Each account has its own Supabase
client, session and saved cache, so switching back is instant. See `src/lib/accounts.ts` and
"Accounts" under Destiny One in `REPOSITORY_DOCUMENTATION.md`. Adding `expo-local-authentication`
means a new development build is needed.

The full list of screens and states to design is in `docs/destiny-one-ui-spec.md`.

## Forced update and maintenance

On launch and on every return to the foreground the app reads `GET /api/app/v1/one/config`
(no token). If its native build number is below the minimum for its platform it shows the update
screen over everything; if a maintenance message is set, everyone sees that instead. Both are set
at `/admin/destiny-one/settings` ("App versions" and "Maintenance"), so a bad build can be retired
without a release. The last answer is cached, so an offline launch is never blocked. Expo Go and
web have no build number and are always let in.
To see either screen in Expo Go, add `EXPO_PUBLIC_D1_PREVIEW_GATE=update` (or `maintenance`) to
`.env.local` and restart with `npx expo start -c`. Only development builds read it.

The same config can offer an update without forcing it. Set "Latest version in the stores"
(e.g. `0.13`) and a few lines of what's new under "Update available prompt". Anyone on an older
X.X sees a sheet listing them with Update and Not now, once per version. The last number is
ignored, so patch releases never prompt. Leave the version blank to turn it off.

## Icons and splash

Generated from `public/img/brand/destiny-icon.svg` by `node scripts/make-icons.mjs` (uses `sharp`
from the repo root's `node_modules`). Re-run it when the mark changes, or replace
`assets/icon.png` by hand with a designed 1024px icon (no transparency).

The icons members can switch to (Profile → App icon) come from the SVGs in `assets/app-icons/source`
by `node scripts/make-app-icons.mjs`. They're built into the app, so a new one needs a store build.

## Releasing (iOS, TestFlight)

Builds run on EAS in the cloud, so no local Xcode is needed.

1. Create the app in App Store Connect with bundle ID `uk.destinytees.one` (needs the Apple
   Developer account).
2. Set the build-time variables on EAS for the `preview` and `production` environments:
   `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (and optionally
   `EXPO_PUBLIC_API_BASE_URL`), in the Expo dashboard or with `npx eas-cli@latest env:create`.
3. `npx eas-cli@latest build --platform ios --profile production`. EAS offers to create the
   distribution certificate, provisioning profile and push (APNs) key; say yes.
4. `npx eas-cli@latest submit --platform ios --latest`.
5. In App Store Connect → TestFlight, add testers by email. Internal testers (people on the App
   Store Connect team) get it straight away; external testers need Beta App Review, usually a day.

Build numbers auto-increment on EAS (`appVersionSource: remote`). To retire a build, raise
"Lowest iOS build allowed" in the admin above it.

Before external TestFlight or the App Store:
- Apple guideline 1.2 (user-generated content) requires reporting and blocking abusive users
  (both built: long-press a message → Report / Block; Settings → Blocked people).
- The privacy policy must say push notifications show a message preview.
- Once the app is live, set `D1_IOS_STORE_URL` on Vercel to its App Store link so the Update
  button stops pointing at TestFlight.

## Android push

Android notifications go through Firebase Cloud Messaging, so an Android build needs a Firebase
project. Without it the app works, but Android phones never get a push token. `app.config.js`
adds the Firebase file to the build when it's there; nothing secret is committed.

1. In the [Firebase console](https://console.firebase.google.com), create a project (Analytics
   off) and add an Android app with package `uk.destinytees.one`. Download `google-services.json`.
2. Give it to EAS as a file variable, for each environment that builds for Android:
   `npx eas-cli@latest env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret --environment production`
   (repeat for `preview` and `development`). For a local build, put the file in this folder
   instead; it's in `.gitignore`.
3. In Firebase → Project settings → Service accounts, generate a new private key (JSON). Upload it
   to EAS: `npx eas-cli@latest credentials --platform android` → production → Google Service
   Account → "Manage your Google Service Account Key for Push Notifications (FCM V1)" → upload.
   Keep the JSON out of the repo, and delete your downloaded copy once it's uploaded.
4. Make a new Android build (the Firebase file is native config, so `eas update` won't carry it)
   and send a test message to a group with the app fully closed.

## App Review sign-in

Sign-in is by email, so Apple and Google reviewers need a demo account with a password (the
"Use password" button on the sign-in screen skips the emailed code). Reviewers also need a group to
look at, and every group needs 3 people including 2 adults.

1. Make a mailbox the church controls, e.g. `appreview@destinytees.uk`, plus two more for the other
   demo members (or plus-addresses of one mailbox, if the mail provider supports them).
2. At `/admin/destiny-one/invites`, invite all three as **adults**, with no leader, admin or safeguarding
   roles. Invited members are staff-verified, so the nightly ChurchSuite sync never touches them.
3. Sign in once as each (emailed code), accept the notices, then set a strong password on the review
   account in Profile → Password.
4. Have a leader create a "App Review" group with the three of them, and post a few ordinary
   messages, a photo and a poll so the reviewer has something to see.
5. Put the review email and password in App Store Connect → App Review Information (and Play
   Console → App content → App access), with a note: "Invite-only church app. This demo account is
   in one group. Long-press a message to Report or Block. Profile → Delete my account deletes the
   account; please don't use it on this account, or the demo stops working."
6. Keep this account and group when clearing test data before launch. Change the password after each
   review if you like, and update both stores when you do.

## v0.8 rollout

v0.8 is 15 stacked PRs (#89 to #104). Merge them **in order**: each is branched from the one before.
Then roll out in this order:

1. **Finish the encryption rollout first (PR #84).** As of 6 October 2026 its migrations are *not* on the
   live database: `d1_message_terms` doesn't exist, 14 of 18 messages are plaintext, and
   `d1_post_message` still has the old signature. Follow #84's order: set `D1_MSG_KEYS`,
   `D1_MSG_KEY_CURRENT` and `D1_SEARCH_KEY` in Vercel, back them up, then apply `20261004_01`, run
   `scripts/destiny-one/encrypt-messages.ts`, and apply `20261004_02`. Every v0.8 migration builds on these.
2. **Apply the v0.8 migrations, `20261006_01` to `_07`, in order, before deploying v0.8.** They're
   safe ahead of the code: new columns have defaults, and the new `d1_post_message` / `d1_edit_message`
   arguments all have defaults, so the current API's calls still match. The API selects the new
   message columns, so the deploy must not go out before them. Run `get_advisors` afterwards.
3. **Deploy** (merging to `main` deploys the API on Vercel).
4. **New builds.** v0.8 adds native modules (`expo-media-library`, `expo-sharing` with an iOS share
   extension and the app group `group.uk.destinytees.one`, `expo-task-manager`, `expo-audio`), so make
   a new dev build and a new TestFlight build. JS-only updates won't carry them. Consider raising
   `min_build_ios` once the new build is out, so the share extension and voice notes are on every phone.
5. **Privacy notice.** Publish the Read receipts paragraph from `docs/content/destiny-one-notices-draft.md`,
   and bump the notice version in `REQUIRED_CONSENTS` so everyone sees it.
6. **Try on a phone:** photo viewer (pinch, swipe down), edit within 15 minutes, @mention someone in a muted
   group, pin, Seen by, typing, a link preview, Reply from the lock screen with the app closed, sharing a
   photo in from Photos, forwarding a photo, Upcoming events, recording and playing a voice note.

## Crash reporting (Sentry)

Off until it's configured, so nothing is reported from local or test builds by default. To switch it
on:

1. Create a Sentry account in the **EU** region (the region can't be changed later) and a React
   Native project.
2. On EAS, for each environment that should report (`npx eas-cli@latest env:create`):
   - `EXPO_PUBLIC_SENTRY_DSN`: the project's DSN (plain text is fine; it only lets the app send
     reports).
   - `SENTRY_AUTH_TOKEN` (secret), `SENTRY_ORG` and `SENTRY_PROJECT`: let builds upload source maps
     so crashes show the real file and line.
3. Once uploads work, consider removing `SENTRY_ALLOW_FAILURE` from `eas.json`, so a failed upload
   fails the build instead of passing silently.
4. After `eas update`, upload that update's source maps too:
   `npx eas-cli@latest update --branch <branch> && npx sentry-expo-upload-sourcemaps dist`.

What it sends, and what it deliberately doesn't, is described in `src/lib/sentry.ts`. Sentry is a
data processor: it needs a data processing agreement and a line in the privacy notice.

## Checks

```bash
npm run typecheck
npx expo lint
npx expo-doctor
npx expo export --platform ios --platform android
```

Backend docs: `REPOSITORY_DOCUMENTATION.md` (§29 and "Destiny One API"), GDPR notes:
`docs/destiny-one-gdpr.md`.
