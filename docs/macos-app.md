# Earpiece for macOS

A menu bar app that keeps the Mac reachable while you're away, shows when voice is acting on it, and tells you what happened when you come back. It also edits voice commands without hand-writing YAML.

Status: built with Electrobun in [`desktop/`](../desktop). `npx earpiece app` downloads it from the GitHub release that matches the installed `earpiece` version; see [Shipping the menu bar app through npm](desktop-distribution.md). Signing and notarization are wired up and wait on a Developer ID Application certificate; [Path to production](desktop-distribution.md#path-to-production) lists what's left. The Electrobun build under `app/` (ignored, no source) is an earlier attempt; see [The December 6 build](#the-december-6-build).

```sh
cd desktop
bun install
bun run dev    # builds and opens the menu bar app
bun test ./test
bun run build  # build/stable-macos-arm64/Earpiece.app and artifacts/macos-arm64-Earpiece.dmg
```

`bun run preview:ui` serves the two windows in a browser with canned data (`src/mainview/dev/mock-rpc.ts`), on port 5199 or the next free one. Open `/#app` or `/#report`. `?theme=dark` forces dark mode, `?state=on-call` or `?state=problem` changes the Status section, `?update=1` shows the update card, and a prompt containing `FAIL` makes the mock save fail.

`bun run build` waits on a lock while `bun run dev` is running, so quit the dev app first. `bundleMode` is `expanded`, so the built app is the app that runs, with no first-launch unpacking. `bun scripts/app-icon.ts` redraws `icon.iconset` from the tray drawing.

Mockups of the earlier popover, the away report and the voice command editor: https://claude.ai/artifact/R54HtmS6BrTBXahLTtuDAv (private to the owner).

## Starting from what Earpiece is

Earpiece is a stdio MCP server. Claude Desktop starts it. You talk to your phone, Claude routes the call to Claude Desktop on the Mac, and Earpiece runs Orca, tmux or Freefall. That leads to a few facts the app has to work with:

- **You're not at the Mac when Earpiece is used.** Anything the app shows during a call is seen by nobody, or by whoever sits at the desk. The app matters before you leave and after you return.
- **Every failure is found on the sidewalk.** A sleeping Mac, a quit Claude Desktop, a config error after an edit or a dropped network all look the same on the phone: Claude can't reach Earpiece. Nothing on the Mac can tell you, because the Mac is the thing that's down.
- **Voice is the only interface during a call.** Approval is the assistant passing `confirmed: true` after it hears you say yes (`server.ts:321`). The app can't add a second approval channel while you're away.
- **Nothing records what voice did.** `tasks.yaml` keeps starts and sends. Reads, check-ins, screen observations, refused calls and errors leave no trace on the Mac. The phone transcript lives in Claude, not here.
- **Orca already shows agents and terminals.** A second terminal viewer is duplicate work and goes stale.
- **Config is YAML read at startup.** An edit needs `earpiece check` and a Claude Desktop restart before it does anything. A typo there is a sidewalk failure.
- **Claude Desktop may already keep the Mac awake.** On this machine `pmset -g assertions` shows `pid (Claude): NoIdleSleepAssertion named: "Electron"`. Idle-sleep assertions don't stop a laptop from sleeping when the lid closes.

## What the app does

Three moments, in order of how much they matter.

### Before you leave: Go out

The menu bar icon shows whether a call would get through. Clicking it opens the Earpiece window on its Status section: one checklist and one button. Failing and warning checks come first with their fixes; passing checks collapse to one line each, and a click shows the full detail.

| Check | Source | Fix offered |
|---|---|---|
| Mac stays awake | `pmset -g assertions`, apps only (system daemons are left out), plus our own `caffeinate -i` while on call | Go out holds the assertion |
| Lid and power | `pmset -g batt`, and `AppleClamshellCausesSleep` from `ioreg`, which says exactly whether closing the lid sleeps this Mac right now | Warn under 30% on battery, and when the lid would sleep it |
| Online | `route -n get default`, no traffic sent | None |
| Claude Desktop running | `ps`, `/Applications/Claude.app/Contents/MacOS/Claude` and its start time | Open Claude |
| Earpiece registered | `claude_desktop_config.json` entry, same parser as setup | Run setup |
| Config valid | `node ~/.earpiece/app/dist/cli.js check` | Show the error with the YAML line |
| Config applied | Config mtime newer than Claude Desktop's launch time | Restart Claude Desktop (asks first; open conversations reload) |
| Phone reaches this Mac | Newest entry in the activity journal. An installed server without the journal asks for an update instead | Test from your phone |

**Go out** (labelled **Go out anyway** while a check fails) turns on on-call mode: holds the sleep assertion, starts the away clock and switches the icon. **Test from your phone** shows "On your phone, open Claude in voice mode and ask: “Which Earpiece adapters are available?”" and waits up to 10 minutes for the next entry in the journal. That's the only end-to-end check, because the app can't see which conversation is connected to this Mac. A green "It works. Your phone reached this Mac 12 s ago" means the whole path works.

### While you're away: visible on the desk

The icon is a pair of earbuds with four states: idle, on call (one wave off each bud), acting (two waves; a tool call in the last 10 seconds) and screen in use (an orange dot; a Freefall observation, decision or running task). A red dot means a check fails. The app icon is the same pair, white on black. Screen in use is the one that matters to someone at the desk, and to you when you wonder later whether a screenshot was taken. Clicking the icon during a call shows the live journal. No controls; the person at the desk shouldn't be able to answer for you.

### When you return: the away report

On-call mode ends when keyboard or mouse input resumes after at least 5 minutes idle (`HIDIdleTime` from `ioreg`, polled every 5 seconds), or when you click **I'm back**. A window opens with what happened since **Go out**:

- Waiting on you, first. Agents in Orca or tmux whose state is waiting, from the app's own `tasks` call.
- Approved actions. Every call that ran with `confirmed: true`: what, when, which target.
- Started work. New tasks with agent, project, branch and current state. **Open in Orca** jumps to the worktree; tmux tasks get **Attach in Terminal**.
- Screen access. Count and times of observations and decisions. Screenshots aren't stored, so there's nothing to show beyond that.
- Refused and failed calls. Missing targets, approval refusals, errors. This is where a misheard request shows up.

Past reports stay in a list, one per on-call session.

### At the desk: shaping what voice can do

The app window's other sections, rarely opened. A sidebar in the style of System Settings picks the section, with Status first; a dot marks a pane with unsaved changes, and drafts survive switching panes. Under 1024px the sidebar shrinks to an icon rail and the update and restart cards move to a banner over the pane. Form rows stack once their group is narrower than 32rem, and the Voice commands and Projects lists move above the editor when the pane is narrower than 42rem. The away report puts its session list in a strip above the report under 768px.

- **Voice commands.** A list (filterable past six commands) and a form per command, grouped as Command, Listen for and Then: description, triggers, params, and either a prompt or a tool with args. The tool picker lists real tools from the app's own server with their read-only and needs-approval tags. Declared params show as insert buttons over the prompt, and a `{name}` with no matching param is flagged before Save. The YAML section shows what Save writes. Drafts are kept per command while you switch. Save (or Cmd+S) writes a temp copy next to `config.yaml`, runs `earpiece check` on it, and only then renames it over the real file. A failed check shows the error and changes nothing. Only changed fields are rewritten, so comments, folded prompts and inline lists stay as they were. Then the sidebar offers the restart.
- **Adapters.** Each adapter with its binary path and its tools as chips coloured by tag; hover one for its description. Freefall's switch saves right away, after a confirm that repeats the screen-access warning from [freefall.md](freefall.md).
- **Projects.** A list and a form for `defaultAgent`, `launchCommand` and `worktreeRoot` per project. Blank and duplicate project keys block Save.
- **Instructions.** The `instructions` text and `instructionsMode` as Append / Replace, with a warning when Replace is picked.
- **General.** The away threshold, where the app shows itself (menu bar, Dock or both) and launch at login (a login item through System Events; macOS asks once for permission). All three live in `desktop.json` and apply on change. Open or Show in Finder for `config.yaml`, and a Claude Desktop restart.

### Updates

The app asks npm for the newest `earpiece` at launch and every 6 hours (`GET https://registry.npmjs.org/earpiece/latest`, no headers beyond Bun's defaults). When the installed server (`package.json` next to the registered `dist/server.js`) or the app (`Contents/Resources/version.json`) is older, the sidebar shows a card on every section: "Earpiece 0.2.0 is out", with both installed versions when they differ. **Update** runs `npx -y earpiece@latest` in Terminal. Setup replaces `~/.earpiece/app`, replaces the app when its build differs, reopens it and offers the Claude Desktop restart. **Later** hides the card until the app restarts or a newer version comes out.

Each new version also posts one macOS notification; `notifiedVersion` in `desktop.json` remembers which. Clicking it opens the window. An unsigned dev build isn't allowed to post notifications (`UNErrorDomain Code=1`), so there you only get the card.

`EARPIECE_UPDATE_URL=off` turns the check off. Any other value replaces the registry URL, which is how to test it against a fake registry that answers `{"version":"9.9.9"}`.

## What it doesn't do

- No voice. The phone and the assistant handle speech.
- No terminal or agent viewer, and no follow-up box. Orca does that, and you're at the desk anyway.
- No approvals from the Mac. See the facts above.
- No second MCP registration. The app's own server copy only answers read-only calls.
- No screen capture of its own, and it never calls `freefall_observe`.
- macOS only.

## Architecture

```
Claude Desktop ──stdio──> earpiece serve ──appends──> ~/.earpiece/activity.jsonl
                                                         │
Earpiece.app (menu bar) ── reads ── config.yaml, tasks.yaml, activity.jsonl
                        ── spawns ── earpiece serve (own copy, EARPIECE_ACTIVITY_FILE=off,
                                     read-only calls: tasks, bridge_adapters, tools/list)
                        ── runs ──── earpiece check
```

### Server change: the activity journal

The one change to the Node server, and useful without the app. After each `tools/call`, `server.ts` appends one JSON line to `~/.earpiece/activity.jsonl` (file mode 0600). `activityFile` in config moves it, `activityFile: false` turns it off, and `EARPIECE_ACTIVITY_FILE` overrides both (`off` disables):

```json
{"at":"2026-12-19T14:02:11.204Z","pid":22140,"tool":"orca_start_task","adapter":"orca","readOnly":false,"needsApproval":false,"confirmed":null,"args":{"project":"my-app","name":"checkout-500","prompt":"Find why checkout returns 500…"},"outcome":"ok","ms":3120,"images":0}
```

- `outcome` is `ok`, `error`, `refused` (approval missing) or `invalid` (bad arguments).
- String args are clipped to 200 characters. Image content is counted, never written.
- The app starts its own server copy with `EARPIECE_ACTIVITY_FILE=off`, and runs `earpiece check` the same way, so the journal only holds calls from the assistant.
- Rotates to `activity.1.jsonl` at 5 MB. Append-only lines, so no lock is needed.
- A write failure never fails the tool call.

### App

- Electrobun 2, with Bun as the main process and React, Tailwind and shadcn in the webviews. `desktop/src/bun` is the main process, `desktop/src/mainview` the two windows (the app window with Status and settings sections, and the away report), `desktop/src/shared` the RPC types.
- No Dock icon by default: a `postBuild` hook sets `LSUIElement` in the bundle's `Info.plist`, because Electrobun has no option for it. **Show in** under General switches at runtime with `Utils.setDockIconVisible`, so Dock or Both needs no rebuild. Dock only removes the tray icon. With a Dock icon the app also gets a menu bar with Settings (Cmd+,), Quit (Cmd+Q), Edit and Window. Clicking the Dock icon, or opening the app again from Finder or Spotlight, opens the app window. Electrobun shows the Dock icon on every reopen, so in menu-bar mode the app hides it again.
- Clicking the tray icon opens or focuses the app window; it opens on Status. An earlier popover under the icon was dropped: macOS often refused to focus it, so it closed itself right after opening. The tray icons are drawn as PNGs at startup. Electrobun's `setImage` drops the template flag, so a state change recreates the tray.
- System facts come from `pmset`, `ioreg`, `ps` and `route`, polled every 5 seconds. Tasks are refreshed every 30 seconds through the app's server copy.
- App state (on-call sessions, away threshold, `showIn`, launch at login) is in `~/.earpiece/desktop.json`. An unknown `showIn` falls back to `menu-bar`, so a bad edit can't hide both icons.
- Node is still required. Run setup opens Terminal with `npx earpiece`.
- To try it without touching your real setup, start it with `EARPIECE_HOME` pointing at a scratch folder and `EARPIECE_CLAUDE_CONFIG` at a copy of `claude_desktop_config.json`. `EARPIECE_DESKTOP_DRIVE=<file>` makes the app read steps from that file (click the tray icon, run script in one of its windows), which is how the windows were clicked through without a mouse.

Why Electrobun after the design said SwiftUI: everything the app needs from macOS is a command-line tool away, and a webview gets shadcn and the same TypeScript as the server. The cost is a polling loop instead of notifications, and a bundled webview runtime.

The macOS webview doesn't restyle an element when an attribute inside `:where()` changes, which broke selected tabs and switches. `index.css` redefines shadcn's `data-active`, `data-checked` and related variants as plain attribute selectors.

## The December 6 build

`app/build/*/Earpiece.app` had two tabs. **Tasks** was a sidebar of agents grouped by waiting, running and finished, with terminal output and a follow-up box. **Health** listed registration, server tool counts, binaries and whether Claude Desktop was running.

Health had the right checks in the wrong form: a page you visit instead of a status you see before leaving. Tasks rebuilt Orca for someone sitting at the Mac, which is the one time Earpiece isn't needed. This design keeps the checks, moves them to the menu bar, and swaps the task viewer for a report of what voice did.

## Limitations

- Closing a laptop lid sleeps the Mac unless it's on power with an external display. The app warns; it doesn't change `pmset`.
- If the Mac goes down, nothing tells your phone. A heartbeat to an outside notifier would, but that sends data off the machine. Not planned.
- The app can't see which Claude conversation is connected to this computer. Test from your phone covers it indirectly.
- The away report only covers calls made after the journal ships.
- Not signed with a Developer ID or notarized yet, so Gatekeeper blocks the DMG's app on first open. Right-click it and choose Open, or run `xattr -cr Earpiece.app`. `electrobun.config.ts` turns on signing and notarization when `ELECTROBUN_DEVELOPER_ID` is set. That needs a Developer ID Application certificate, and this Mac only has an Apple Development one.

## Pieces

- [x] Activity journal in `server.ts`, config key, tests for each outcome and clipping
- [x] `desktop/` Electrobun app, menu bar icon and status model
- [x] Go-out checklist and on-call mode
- [x] Test from your phone
- [x] Away report and history
- [x] Settings: voice command editor with check, then adapters, projects, instructions
- [x] DMG and app icon
- [x] UI pass on all three windows ([desktop-ui-pass.md](desktop-ui-pass.md))
- [x] Signing and notarization config, npm platform package and `earpiece app` ([desktop-distribution.md](desktop-distribution.md))
- [ ] Developer ID signing and notarization (needs a Developer ID Application certificate)
