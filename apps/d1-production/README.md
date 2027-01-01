# D1 Production

The booth app for Destiny Church services, on Macs and Windows PCs. Everyone in
the booth sees the same plan, the same clock and the same next change.

It stands alone: it doesn't use the website, Supabase or Destiny One. The booth
computers talk to each other over the production network, and one of them reads
the plan from its public ChurchSuite page.

**Status: part one** (stage 2 of the scope). Go moves the plan on. It doesn't
touch any gear yet: every change is made by hand.

## What it does

- **Tech Lead** has the only Go, with Undo, Back, Pause and Jump. Sees who is ready, how far behind the service is and when it will finish.
- **Sound, Screen, Cameras, Lights** each see their own next change and press I'm ready. Teams edit their own cues until the service starts.
- **The Lights timeline**: the whole service as one connected strip, a segment for each item. Looks run into each other with their fades drawn on the join, over a row for the BSL light. It waits for Go rather than running to a clock.
- **Call to everyone**: an on-the-spot change ("last verse twice") fills every screen until that station presses Got it. The Tech Lead sees who hasn't.
- **A late sermon**: the Tech Lead gives it its full time, or shortens it to finish on time. Screen is told which timer to set in ProPresenter.
- **Photography** is a page on a phone, with a black "No photos" screen that stays up even if the Wi-Fi drops.
- **If the Tech Lead's computer stops**, every station keeps its own copy and the clock carries on. Someone holds "take over" on the Screen computer, and Go moves there. It never moves by itself. Setup can hand it back.

## Setting up a booth

1. Install it on every booth computer, all on the same private network.
2. On the Tech Lead's computer, choose **Tech Lead**.
3. In **Setup**, paste the plan's link. In ChurchSuite, open the published plan, choose Go to plan page and copy the address. Do this for each service, and press **Check for changes** before it starts.
4. In **Setup**, press **Add a computer** and type the code on each other computer. Each one does this once.
5. Photographers join the production network, scan the code in Setup, and the Tech Lead says yes to each phone.

Macs ask to allow the local network, and Windows asks about the firewall: say yes, for **private** networks.

## Working on it

```bash
npm install
npm test               # the timing on screen
npm run test:engine    # the rules, ChurchSuite, and linked computers over real sockets
npm run tauri:dev      # the app
npm run tauri:mac      # universal .app and .dmg
```

The Windows installer is made on a Windows PC with `npm run tauri:windows`.

To try several computers on one Mac, run one bridge for each and open each in a browser tab:

```bash
npm run build                                   # the phone page is served from dist/
npm run bridge -- "Lead Mac" 47810 5001 plan.json
npm run bridge -- "Screen Mac" 47820 5002
npm run dev                                     # http://localhost:1440/?bridge=5001 and 5002
```

`plan.json` is a `Plan` from `crates/engine/src/model.rs`. Never commit a real one: this repository is public.

## How it should look

ProPresenter is the standard (Kai, 2027-01-01): flat panes, thin lines, plain small text, and one orange outline for what is live. One running order on the left, one job in the middle, messages on the right.

- Five text sizes, set once at the top of `src/styles.css`. Don't add a sixth, and don't bold for emphasis.
- Orange is Go and the current item, nothing else.
- Say a thing once. If the running order shows it, no other panel repeats it.
- Something that matters only sometimes appears only then.
- The Text size slider (or Cmd/Ctrl with + and -) scales all of it, and is remembered on each computer.

## How it fits together

### Where the plan comes from

From the plan's public page (`https://destinytees.churchsuite.com/-/plans/...`), with no keys and no API. Programs get a robot check there, so the app opens the page in a window of its own, like any browser. If a check appears, a person answers it in that window. Once the plan is on the page, the app reads it, keeps first names only, and closes the window. It reads only when somebody asks.

Roles on the page (Tech Lead, Sound, Screen, Lights, Cameras, Photography) fill in who is on each station. The sermon is the longest Talk of 10 minutes or more, because short links are often typed Talk too. Items called Post-service don't count towards the finish time. Go starts at the item planned nearest to now, because plans begin with set-up. Started more than two hours outside its own times, a plan runs as practice: its times move to now.

Reading through ChurchSuite's API is also built (Setup > Connect with API keys instead), but has never been used with a real account.

| Path | What's in it |
|---|---|
| `crates/engine` | Everything that matters, with no window: `booth.rs` (the rules), `cues.rs`, `plan_link.rs`, `churchsuite.rs` (the API), `node.rs` (running or following the clock), `wire.rs` (what is said between computers) |
| `src-tauri` | The window, the plan page window, the keychain and closing safely |
| `src` | The screens (React). `main.tsx` is the app, `phone.tsx` the photographers' page |

One computer runs the clock. The others follow it over a WebSocket (TCP 47810) and find it by a signed call it makes every second (UDP 47811). Each keeps a full copy on disk. When another computer takes over, the booth's `term` goes up and the highest term wins, so an old clock that comes back gives way.

### Who can get in

- The setup code is swapped once for the booth's key. It lasts 10 minutes, works once, and five wrong tries end it. After that, both sides prove they hold the key without sending it.
- Only the computer that runs the clock can press Go. Other computers can only speak for their own station.
- Phones need the Tech Lead's yes, and are signed out when the next service's plan opens. They are sent shots and times, never names or comments.
- Only first names are kept from ChurchSuite.
- ChurchSuite API keys, if ever used, live in the Mac's keychain or Windows' credentials, on the clock computer only.
- **The link isn't encrypted**, so the booth must be on a private network. Destiny's production network is one: guests are on a separate one that can't reach it.
