# Project Instructions

## Git

- Never push directly to `main`. Work on a feature branch (branch off `main`, e.g. `feature/short-description`).
- Push the feature branch and open a pull request for every change.
- PRs must be reviewed and approved before merging — do not self-merge without approval.
- **Always start from the latest commit.** Before creating a branch or worktree, run `git fetch origin` and branch from `origin/main`, not from a local `main` that may be behind. Before committing and before pushing, fetch again and check nothing landed underneath you (`git log HEAD..origin/main`); if it did, rebase or merge `origin/main` in first. When reviewing or auditing code, read it at `origin/main`, and say so if the local checkout is behind.
- Exception: if the user explicitly tells you to push to `main` (e.g. "push this to main"), do so directly — no feature branch or PR needed for that change. The instruction applies only to the change it was given for.

## Keeping the local checkout current (Destiny One / Expo)

Expo and the Next dev server serve whatever is on disk in the checkout they were started from, so a stale local `main` means the simulator silently shows old code. This has caused "my change didn't reach the app" reports.

- Before starting or restarting a dev server, or telling the user a change is ready to try on the simulator: run `git fetch origin` and check `git status -sb`. If the checkout is behind `origin/main`, fast-forward it (`git pull --ff-only origin main`) or say it is behind.
- After a PR merges, update the local `main` checkout the dev server runs from, and re-run `npm install` in `apps/destiny-one` if its `package.json` changed.
- **Release builds are the default.** To put Destiny One on the simulator or a phone, build it in Release from `apps/destiny-one`: `npx expo run:ios --configuration Release` (add `--device` for a connected iPhone). A Release build carries its own JavaScript bundle, so it runs without Metro and shows exactly what was on disk when it was built: after pulling, rebuild rather than just restarting Expo.
- Use a debug development build (`npx expo run:ios`, then `npx expo start -c`) only when the user asks for one, or for live reload while debugging. In that case, after pulling, restart Expo with a cleared cache: `npx expo start -c`.
- When the user says a change is missing on the simulator, check first: was the installed build made before the change (a Release build needs rebuilding after every pull), or, for a debug build, which checkout/branch Expo is serving (`lsof -a -p <expo pid> -d cwd`). Then: is the checkout behind `origin/main`, and is the PR actually merged. Only then look at the code.
- **If the app crashes the moment it opens, or a build fails, check these first** (they come up again and again, mostly in a new worktree):
  - **Opens then closes at once**: `apps/destiny-one/.env.local` is missing. It is gitignored, so a new worktree never has it, and the build still succeeds. Copy it from the main checkout **before** building, then rebuild (the values are baked into the bundle): `cp /Users/kaimathema/Projects/destinychurch/apps/destiny-one/.env.local apps/destiny-one/`. The console says `Missing EXPO_PUBLIC_SUPABASE_URL`.
  - **"The sandbox is not in sync with the Podfile.lock"**: run `pod install` in `apps/destiny-one/ios`, then build again.
  - **`pod install` fails with `Unicode Normalization not appropriate for ASCII-8BIT`**: run `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8` first.
  - **Anything else**: read the reason before changing code: `xcrun simctl launch --console-pty booted uk.destinytees.one`, or the newest `DestinyOne-*.ips` in `~/Library/Logs/DiagnosticReports`.
  - After any build, open the app and check it stays open before saying it is ready.
  - `expo run:ios` rewrites the `ios` and `android` scripts in `package.json`. Don't commit that.
- Say clearly if a feature lives in an unmerged PR or needs an unapplied Supabase migration, so it is not mistaken for a stale build.

## Destiny One versions

- **Every PR that changes the Destiny One app (`apps/destiny-one`) bumps its version** in `apps/destiny-one/app.json`: the patch number by default (0.14.0 → 0.14.1). Bump X.X (0.14 → 0.15) only when the user asks for a new release number.
- A stacked PR bumps from its base PR's version, not from `main`'s.
- Add a "What's new" entry at the top of `apps/destiny-one/src/lib/releases.ts` for anything members would notice. A patch entry shows the release splash only with `splash: true` (see the policy at the top of that file): set it for new features, leave it off for small fixes.
- Say the new version in the PR title and description.

## Destiny One copy

- **The UI explains itself.** Don't add a sentence under a control, title or row to say what it does. If something needs explaining, fix the label, icon or layout first (a row that can be tapped gets a chevron, not "Tap to...").
- Keep words only for what the screen can't show: safeguarding and privacy, under-18 rules, something that can't be undone, why something is unavailable, an error or an empty screen. One short sentence.
- How-to answers belong in Help (`apps/destiny-one/src/app/help.tsx`), and limits in the error shown when someone reaches them.
- Only the **safeguarding team** can read chats or see blocks. Never write that leaders can.

## Documentation

- **Keep REPOSITORY_DOCUMENTATION.md in sync** — This is the single source of truth for the codebase
- After adding/changing major features:
  - New pages or routes → update Routing & Pages section
  - New components → update Components section
  - New database tables → update Database Schema section
  - New API endpoints → update API Routes section
  - New utility libraries → update Libraries & Utilities section
- When in doubt about how something works, check REPOSITORY_DOCUMENTATION.md first
- The docs are comprehensive and explain the "why" behind design decisions

## Emojis

- **No emojis in UI/UX**: User-facing interfaces (React components, HTML) should not use emojis
- **Emojis OK in logs/console**: Use emojis freely in CLI output, server logs, and backend scripts for readability
- **Emojis OK in text**: Comments, console.logs, and markdown documentation can use emojis
- Examples:
  - UI: No emoji in buttons, labels, alerts. Use text labels instead: "Complete" not "✓ Complete"
  - Logs: `console.log("📝 Generating page...")` is fine
  - Workflow output: `echo "✓ Type-check passed"` is fine

## General

- If you have a better idea, say so
