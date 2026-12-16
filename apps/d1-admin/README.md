# D1 Admin

Destiny One for leaders and admins, on the Mac. Built from the design canvas (kept in `design/`)
"The One App — Mac": group chat plus the admin queues (reports, access
requests, paused groups, people, invites, communities, feedback, audit log,
app settings), the website's admin (posts, sermons, announcements, links pages,
the shop, design tickets, HR and the rest), Today, Inbox and Schedule, search
across all of it, a menu bar popover, notifications, and chats you can lock
with Touch ID.

Tauri 2 (Rust, `src-tauri/`) around a React + Vite UI (`src/`). It uses the
same backend as the phone app (`/api/app/v1/one`) and the website's admin
(`/api/admin/destiny-one`). How it fits together is in
`REPOSITORY_DOCUMENTATION.md` under "D1 Admin".

## Who can sign in

Leaders and admins, website admins included. The rail shows only the areas your
roles open. An admin without an active Destiny One account gets in without
Messages.

| Role | Pages |
|---|---|
| Destiny One Admin | Access requests, People, Invites, Communities, Feedback, App settings |
| Safeguarding Admin | Reports, Paused groups, Safeguarding log |
| Any admin role | Today, Inbox, Schedule, and the website sections that role opens, worked on inside the app |
| Leader (no admin role) | Chat, and managing the groups you lead |

## What asks for Touch ID

The app opens straight in. Touch ID (or the Mac's password) is asked for:

- chats you lock, with the padlock at the top of the chat
- Reports and the Safeguarding log
- approving or changing people, and app settings
- deleting, removing, leaving and archiving, on the website too
- giving someone access to the admin, changing it or taking it away

All but the first two can be turned off in Settings. Everything locks again after
2 minutes away from the app.

## Running it (on a Mac)

You need Node 22+, Rust (`curl https://sh.rustup.rs -sSf | sh`) and the Xcode
command line tools (`xcode-select --install`).

```bash
cd apps/d1-admin
cp .env.example .env.local     # fill in the Supabase URL and publishable key
npm install
npm run tauri:dev              # the app, with hot reload
```

`npm run dev` alone serves the UI in a browser for layout work. There's no
Keychain, Touch ID or menu bar there, and the API needs CORS, so use
`tauri:dev` for anything real.

The website's API host must be in `src-tauri/capabilities/default.json`
(the HTTP allow-list); the app refuses to send its token anywhere else. For a
local website, `http://localhost:3000` is already listed: set
`VITE_API_BASE_URL=http://localhost:3000`.

## Building the app

```bash
npm run tauri:build
```

The `.dmg` is in `src-tauri/target/release/bundle/dmg/` and the `.app` in
`src-tauri/target/release/bundle/macos/`.

The build is **unsigned** for now. The first time someone opens it, macOS
blocks it: right-click the app, choose Open, then Open again. After that it
opens normally. Updates are by hand: install the new `.dmg` over the old app.

### When the Apple Developer account is ready

1. In Xcode, create a "Developer ID Application" certificate in your keychain.
2. In `src-tauri/tauri.conf.json`, set `bundle.macOS.signingIdentity` to its
   name (`"Developer ID Application: Destiny Church (TEAMID)"`).
3. For notarisation, set `APPLE_ID`, `APPLE_PASSWORD` (an app-specific
   password) and `APPLE_TEAM_ID` in the environment before `npm run tauri:build`.

A signed, notarised build opens without the warning, and auto-update
(`tauri-plugin-updater`) can be added on top.

## Backend this needs

- Migration `supabase/migrations/20261011_01_destiny_one_restrictions_escalation.sql`
  applied (timed restrictions and report escalation). Without it, Restrict and
  Escalate fail; everything else works.
- The website deployed with every section the app opens listed in
  `lib/desktopApi.ts`. A section that isn't deployed yet says it can't be
  reached; the rest keeps working.
- The website deployed with the bearer-token support for
  `/api/admin/destiny-one` and the new `whoami`, `restrict`, `escalate` and
  `audit` routes.

## Still done on the website

Adding a new website block (event cards, buttons) while writing a post,
connecting Spotify for song requests, refunds (in Stripe), and playing videos
(on YouTube; podcast episodes play in the app).

## Icons

`src-tauri/icons/source.png` is the 1024px master; `npm run icons` regenerates
the set. `tray.png` is the menu bar template icon (black on transparent).
