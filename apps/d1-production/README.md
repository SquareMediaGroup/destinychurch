# D1 Production

The booth app for Destiny Church services, on Macs and Windows PCs. Everyone in
the booth sees the same plan, the same clock and the same next change.

It stands alone: it doesn't use the website, Supabase or Destiny One. The booth
computers talk to each other over the production network, and one of them reads
the plan from its public ChurchSuite page.

**Status: not yet used on a Sunday.** ProPresenter has been worked for real
(22.1, on a laptop with no screens attached). Everything else has only met
pretend gear. Every system starts as watch only, so on the day it can sit
next to the real gear and touch nothing until the Tech Lead says so.

## What it does

- **Tech Lead** sees the service as tiles and has the only Go, with Undo, Back, Pause and Jump. Sees who is ready, how far behind the service is and when it will finish.
- **Sound, Screen, Cameras, Lights** each see their own next change and press I'm ready. Teams edit their own cues until the service starts.
- **The Lights timeline**: the whole service as one connected strip, a segment for each item. Looks run into each other with their fades drawn on the join, over a row for the BSL light. It waits for Go rather than running to a clock.
- **Gear** (below): one Go can open the song, cut the camera and change the lights, from whichever computers they are on.
- **The room's sound** against the limit (98 dB unless changed), from a measuring microphone on the Sound computer. The loudest ten seconds of each item go in the report. It never records.
- **Checklists** before, during and after for each team, a **rehearsal** that wipes itself, and a **report** of planned against actual for each service.
- **The online host** has a page of their own on a phone or laptop: what is on, what is next, how long is left, and a way to write to the booth.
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

## Gear

Each system is set up on **one** computer, in Gear. The others get it from there, so Sound can work the desk even if another computer is the one connected to it.

| System | What the app can do | Needs |
|---|---|---|
| ProPresenter | Slides and playlist, stage message, timers, stage layouts, messages (a call to a parent), looks, macros, props, clearing | Settings > Network on |
| ATEM | Next, cut, fade, overlays, keys, stills, macros, record. Follows the panel | Its address |
| PTZ cameras (DVIP) | Saved shots, moving, zoom, focus, tally light | Each address and its ATEM input |
| OBS | Start and end the stream and recording, and how healthy it is | WebSocket server on, with its password |
| Avolites Titan | Play and release looks, step through cue lists. Never makes or changes one | Titan open on the lighting PC |
| GLD-80 | Mutes, small fader moves, scenes. Shows names, colours and 48 volts | Its address and MIDI channel |

**Camera pictures over NDI.** Cameras sees each camera's picture before it goes live, and the Tech Lead sees what is on the stream. Each computer takes the pictures straight from the network, a small copy only, and only while somebody is looking. Every computer that shows them needs the free NDI Tools from ndi.video: NDI's licence doesn't let other apps include it.

**Slides that follow Playback.** When songs play from MultiTracks' Playback, its MIDI cues change the slides. On a Mac, D1 Production appears in Playback as a MIDI destination; from an iPad or another Mac, use a network session in Audio MIDI Setup. It reads the cues MultiTracks makes for ProPresenter filled in from 0: note 17 (F-1) a playlist, 18 (F#-1) an item, 19 (G-1) a slide, with the number as the velocity. Item numbers count headings. The playlist number is shown but not used: the playlist is the one picked on the Screen station. An item that isn't on or coming up is refused, and so are its slides, because those numbers are typed by hand and shift when a playlist changes. The Tech Lead is told when Playback starts the next song. Turn off ProPresenter's own MIDI link, or both will change the slides.

**Slides that follow the singing.** For songs without tracks: it waits while Playback's cues are coming. On the Screen computer, with the lead vocal on a channel of its own. It already knows the words, so a badly heard line is still found. Practice says when it would change and changes nothing: start there. Pressing a slide yourself always wins. It runs only during songs, never goes past the last slide, and needs a 148 MB speech model (whisper.cpp's base.en, fetched once from Gear and checked). Nothing is recorded or sent anywhere.

- **Watch first.** Everything starts as watch only. The Tech Lead allows control system by system, then chooses which of ProPresenter, ATEM and Avolites Go works. The screen says what Go will send before it is pressed, and what failed after.
- **Names join things up.** Go opens the playlist entry with the item's name, and plays the look with the Lights cue's name. The camera is chosen on the item's Cameras cue.
- **Guard rails.** A camera on the stream can't be sent to a saved shot and only creeps. A fader can't rise above 0 dB or by more than 6 dB at once, and can't be moved at all until the desk has said where it is. Go never releases a look that isn't in anybody's cue, such as the BSL light. Phantom power is shown, never switched.
- **ProPresenter's playlist.** Nothing counts as open until something has been shown, so pick the service's playlist on the Screen station before the first Go. Empty placeholders can't be opened. Starting the preacher's timer never changes its saved length.
- **The GLD can't be asked what is muted.** It only says so when something moves, so a channel reads "Not moved yet" until then.

**Avolites:** set it up on the lighting PC itself, as `localhost`. To check Titan is ready, open `http://localhost:4430/titan/get/System/SoftwareVersion` in a browser there: it should show a version number. (Learnt from the talent show buzzers, since removed.)

To try it with no gear, run `cargo run -p d1p-gear --example pretend` and use the addresses it lists at the top of its file.

## Working on it

```bash
npm install
npm test               # the timing on screen
npm run test:engine    # the rules, linked computers over real sockets, and every gear connection against pretend gear
npm run tauri:dev      # the app
npm run tauri:mac      # universal .app and .dmg
```

The app itself needs `cmake` to build (`brew install cmake`), for the speech engine. The engine tests don't.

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

ProPresenter is the standard (Kai, 2027-01-01): things you can see and press in the middle, in colour, with stepped greys around them, plain small text, and one orange outline for what is live.

- Six greys, darkest to lightest: lines, wells, bars, panes and tiles, buttons, chosen. A pane is told apart by its grey, not by a border.
- A tile's colour is its type (Song, Talk, Video...), from `src/lib/kinds.ts`.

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
| `crates/gear` | One file per system, and `fake/`, a pretend version of each. `follow.rs` works out where in a song the singer is, `hear.rs` listens. `tracks.rs` receives Playback's cues |
| `src-tauri` | The window, the plan page window, the keychain and closing safely |
| `src` | The screens (React). `main.tsx` is the app, `phone.tsx` the photographers' page |

One computer runs the clock. The others follow it over a WebSocket (TCP 47810) and find it by a signed call it makes every second (UDP 47811). Each keeps a full copy on disk. When another computer takes over, the booth's `term` goes up and the highest term wins, so an old clock that comes back gives way.

### Who can get in

- The setup code is swapped once for the booth's key. It lasts 10 minutes, works once, and five wrong tries end it. After that, both sides prove they hold the key without sending it.
- Only the computer that runs the clock can press Go. Other computers can only speak for their own station.
- Phones need the Tech Lead's yes, and are signed out when the next service's plan opens. They are sent shots and times, never names or comments.
- Only first names are kept from ChurchSuite.
- A station can work its own gear and no other. The Tech Lead's computer checks every request, and so does the computer the gear is on.
- ChurchSuite API keys, if ever used, and the OBS password live in the Mac's keychain or Windows' credentials. They are never in a file or sent to another computer.
- **The link isn't encrypted**, so the booth must be on a private network. Destiny's production network is one: guests are on a separate one that can't reach it.
