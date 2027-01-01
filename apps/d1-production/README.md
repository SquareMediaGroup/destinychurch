# D1 Production

The booth app for Destiny Church services, on Macs and Windows PCs. Everyone in
the booth sees the same plan, the same clock and the same next change.

It stands alone: it doesn't use the website, Supabase or Destiny One. The booth
computers talk to each other over the church network, and one of them reads the
plan from ChurchSuite.

**Status: part one** (stage 2 of the scope). Go moves the plan on. It doesn't
touch any gear yet: every change is made by hand.

## What it does

- **Tech Lead** has the only Go, with Undo, Back, Pause and Jump. Sees who is ready, how far behind the service is and when it will finish.
- **Sound, Screen, Cameras, Lights** each see their own next change and press I'm ready. Teams edit their own cues until the service starts.
- **Call to everyone**: an on-the-spot change ("last verse twice") fills every screen until that station presses Got it. The Tech Lead sees who hasn't.
- **A late sermon**: the Tech Lead gives it its full time, or shortens it to finish on time. Screen is told which timer to set in ProPresenter.
- **Photography** is a page on a phone, with a black "No photos" screen that stays up even if the Wi-Fi drops.
- **If the Tech Lead's computer stops**, every station keeps its own copy and the clock carries on. Someone holds "take over" on the Screen computer, and Go moves there. It never moves by itself. Setup can hand it back.

## Setting up a booth

1. Install it on every booth computer, all on the same private network.
2. On the Tech Lead's computer, choose **Tech Lead**.
3. In **Setup**, connect ChurchSuite. In ChurchSuite go to Account > OAuth Apps, add an app called D1 Production, allow `planning.read` and `rotas.read`, and add a secret. Use its own app, not the website's.
4. In **Setup**, press **Add a computer** and type the code on each other computer. Each one does this once.
5. Photographers scan the code in Setup, and the Tech Lead says yes to each phone.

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

## How it fits together

| Path | What's in it |
|---|---|
| `crates/engine` | Everything that matters, with no window: `booth.rs` (the rules), `cues.rs`, `churchsuite.rs`, `node.rs` (running or following the clock), `wire.rs` (what is said between computers) |
| `src-tauri` | The window, the keychain and closing safely |
| `src` | The screens (React). `main.tsx` is the app, `phone.tsx` the photographers' page |

One computer runs the clock. The others follow it over a WebSocket (TCP 47810) and find it by a signed call it makes every second (UDP 47811). Each keeps a full copy on disk. When another computer takes over, the booth's `term` goes up and the highest term wins, so an old clock that comes back gives way.

### Who can get in

- The setup code is swapped once for the booth's key. It lasts 10 minutes, works once, and five wrong tries end it. After that, both sides prove they hold the key without sending it.
- Only the computer that runs the clock can press Go. Other computers can only speak for their own station.
- Phones need the Tech Lead's yes, and are signed out when the next service's plan opens. They are sent shots and times, never names or comments.
- Only first names are read from ChurchSuite. Surnames, lyrics and chords are left there.
- The ChurchSuite keys live in the Mac's keychain or Windows' credentials, on the clock computer only.
- **The link isn't encrypted**, so the booth must be on a private network that guests can't join.
