# Earpiece for macOS

A menu bar app that checks whether a call from your phone would get through, shows when voice is acting on the Mac, and edits voice commands without hand-writing YAML.

Status: built with Electrobun in [`desktop/`](../desktop). `npx earpiece app` downloads it from the GitHub release that matches the installed `earpiece` version; see [Shipping the menu bar app through npm](desktop-distribution.md). Signing and notarization are wired up and wait on a Developer ID Application certificate; [Path to production](desktop-distribution.md#path-to-production) lists what's left. The Electrobun build under `app/` (ignored, no source) is an earlier attempt; see [The December 6 build](#the-december-6-build).

```sh
cd desktop
bun install
bun run dev    # builds and opens the menu bar app
bun test ./test
bun run build  # build/stable-macos-arm64/Earpiece.app and artifacts/macos-arm64-Earpiece.dmg
```

`bun run build` waits on a lock while `bun run dev` is running, so quit the dev app first. `bundleMode` is `expanded`, so the built app is the app that runs, with no first-launch unpacking. `bun scripts/app-icon.ts` redraws `icon.iconset` from the tray drawing.

Mockups of the earlier popover, the removed away report and the voice command editor: https://claude.ai/artifact/R54HtmS6BrTBXahLTtuDAv (private to the owner).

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

![Status: Ready for calls, one thing to check, the phone test and seven passing checks](../assets/screenshots/app-status.png)

![Adapters: each app Earpiece drives and its tools, tagged read-only, needs approval or changes things](../assets/screenshots/app-adapters.png)

The screenshots come from the built app pointed at a demo config: `EARPIECE_HOME`, `EARPIECE_CLAUDE_CONFIG` and `EARPIECE_DESKTOP_DRIVE` set, sections clicked through the drive file, windows captured with `screencapture -l`.

### Status: would a call get through

The menu bar icon shows whether a call would get through; a red dot means a check fails. Clicking it opens the Earpiece window on the section you picked last, General the first time. While a check fails, every other section shows a red banner that names the problem ("Calls won't get through. Claude Desktop isn't running.") with the button that fixes it, and the Status item in the sidebar gets a red mark. The Status section is one checklist. Failing and warning checks come first with their fixes; passing checks collapse to one line each, and a click shows the full detail.

| Check | Source | Fix offered |
|---|---|---|
| Mac stays awake | `pmset -g assertions`, apps only (system daemons are left out) | Warn when nothing holds an idle-sleep assertion |
| Lid and power | `pmset -g batt`, and `AppleClamshellCausesSleep` from `ioreg`, which says exactly whether closing the lid sleeps this Mac right now | Warn under 30% on battery, and when the lid would sleep it |
| Online | `route -n get default`, no traffic sent | None |
| Claude Desktop or Codex running | `ps` for the app and its start time. Of the ones Earpiece is registered with, one is enough | Open the app |
| Earpiece registered | The `earpiece` entry in `claude_desktop_config.json` or in Codex's `~/.codex/config.toml`, and the Node binary and `server.js` it points at exist (a Node upgrade can remove one) | Run setup |
| Config valid | `node ~/.earpiece/app/dist/cli.js check` | Show the error with the YAML line |
| Config applied | Config mtime newer than the app's launch time | Restart Claude Desktop or Codex (asks first and says what it interrupts). Not offered while the config has an error |
| Phone reaches this Mac | Newest entry in the activity journal. An installed server without the journal asks for an update instead | Test from your phone |

Tasks that are waiting on you or running are listed under the checks. **Open** shows one in Orca or attaches to its tmux session in Terminal.

**Test from your phone** says to ask “Which Earpiece adapters are available?” in voice mode and waits up to 10 minutes for the next entry in the journal. If none comes it says so and offers another try. The test is off while a check fails or activity logging is off. That's the only end-to-end check, because the app can't see which conversation is connected to this Mac. A green "It works" means the whole path works.

### Claude Desktop and Codex

Earpiece can be registered in either or both. The app uses the one that's registered and running, and Claude Desktop when both are. Checks, config edits and restart prompts follow that choice. The Codex app also ships as `ChatGPT.app` with the bundle ID `com.openai.codex`; an older ChatGPT app at the same path has another ID and is ignored.

A Codex entry usually runs `npx -y earpiece@latest serve`, so there's no installed `server.js`. The app then runs the same command with `check` in place of `serve`, and `serve` for its own copy, finding `npx` through the login shell because an app opened from Finder has a bare `PATH`. With only Codex registered, **Update** runs `npx -y earpiece@latest app`, which leaves Claude Desktop's config alone. An entry without `@latest` keeps running the version `npx` downloaded first. When npm has a newer one, **Earpiece registered** warns and says what to change. Other MCP hosts aren't detected.

### The menu bar icon

The icon is a pair of earbuds with three states: idle, acting (two waves; a tool call in the last 10 seconds) and screen in use (an orange dot; a Freefall observation, decision or running task). A red dot means a check fails. The app icon is the same pair, white on black. Screen in use is the one that matters to someone at the desk, and to you when you wonder later whether a screenshot was taken.

### Settings: shaping what voice can do

A sidebar in the style of System Settings picks the section; a dot marks a pane with unsaved changes, and drafts survive switching panes. Closing the window with unsaved drafts hides it, so they're there when you open it again; quitting asks first. Cmd+1 to Cmd+6 switch sections, Cmd+N starts a command or project, Cmd+S saves and Cmd+F filters commands. When something else edits `config.yaml`, such as an agent using the Earpiece skill, the window reloads it and keeps your drafts. Under 1024px the sidebar shrinks to an icon rail and the update and restart cards move to a banner over the pane. Form rows stack once their group is narrower than 32rem, and the Voice commands and Projects lists move above the editor when the pane is narrower than 42rem.

- **Voice commands.** A new command can start from one of the recipes in [config.example.yaml](../config.example.yaml) or from a copy of another command, and takes its name from the first phrase. A list (filterable past six commands) and a form per command, grouped as Command, Listen for and Then: description, triggers, params, and either a prompt or a tool with args. The tool picker lists real tools from the app's own server with their read-only and needs-approval tags, and then every argument the tool takes. An argument gets a fixed value or, with the microphone button, a param filled from what you say. Save names a required one that's still blank. Declared params show as insert buttons over the prompt, and a `{name}` with no matching param is flagged before Save. The YAML section shows what Save writes. Drafts are kept per command while you switch. Save (or Cmd+S) writes a temp copy next to `config.yaml`, runs `earpiece check` on it, and only then renames it over the real file, or over the file a symlinked `config.yaml` points at. If the file changed during the check, the edit is applied again to the new version. A failed check shows the error and changes nothing. Only changed fields are rewritten, so comments, folded prompts and inline lists stay as they were. Then the sidebar offers the restart.
- **Adapters.** Each adapter with the programs it runs, a warning for one that isn't installed, and its tools as chips coloured by tag; hover one for its description. Freefall's switch saves right away, after a confirm that repeats the screen-access warning from [freefall.md](freefall.md).
- **Projects.** **All projects** sets the global `defaultAgent` and `projectsRoot`. Below it, a list and a form for `defaultAgent`, `launchCommand` and `worktreeRoot` per project. A project added to the file while you edit is kept. Blank and duplicate project keys block Save.
- **Instructions.** The `instructions` text and `instructionsMode` as Append / Replace, with a warning when Replace is picked. **What the assistant gets** shows the whole text the server sends, built-in rules included.
- **General.** Where the app shows itself (menu bar, Dock or both) and launch at login (a login item through System Events; macOS asks once for permission). Both live in `desktop.json` and apply on change. Open or Show in Finder for `config.yaml`, a Claude Desktop restart, and the installed version with **Check for updates**.

### Updates

The app asks npm for the newest `earpiece` at launch and every 6 hours (`GET https://registry.npmjs.org/earpiece/latest`, no headers beyond Bun's defaults). When the installed server (`package.json` next to the registered `dist/server.js`) or the app (`Contents/Resources/version.json`) is older, the sidebar shows a card on every section: "Earpiece 0.2.0 is out", with both installed versions when they differ. **Update** runs `npx -y earpiece@latest` in Terminal. Setup replaces `~/.earpiece/app`, replaces the app when its build differs, reopens it and offers the Claude Desktop restart. **Later** hides the card until the app restarts or a newer version comes out.

Each new version also posts one macOS notification; `notifiedVersion` in `desktop.json` remembers which. Clicking it opens the window. An unsigned dev build isn't allowed to post notifications (`UNErrorDomain Code=1`), so there you only get the card.

`EARPIECE_UPDATE_URL=off` turns the check off. Any other value replaces the registry URL, which is how to test it against a fake registry that answers `{"version":"9.9.9"}`.

## What it doesn't do

- No voice. The phone and the assistant handle speech.
- No terminal or agent viewer, and no follow-up box. Status only lists tasks and opens them where they run. Orca does that, and you're at the desk anyway.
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

- Electrobun 2, with Bun as the main process and React, Tailwind and shadcn in the webviews. `desktop/src/bun` is the main process, `desktop/src/mainview` the app window (Status and settings sections), `desktop/src/shared` the RPC types.
- No Dock icon by default: a `postBuild` hook sets `LSUIElement` in the bundle's `Info.plist`, because Electrobun has no option for it. **Show in** under General switches at runtime with `Utils.setDockIconVisible`, so Dock or Both needs no rebuild. Dock only removes the tray icon. With a Dock icon the app also gets a menu bar with Settings (Cmd+,), Quit (Cmd+Q), Edit and Window. Clicking the Dock icon, or opening the app again from Finder or Spotlight, opens the app window. Electrobun shows the Dock icon on every reopen, so in menu-bar mode the app hides it again.
- Clicking the tray icon opens or focuses the app window, on the section picked last (`section` in `desktop.json`). An earlier popover under the icon was dropped: macOS often refused to focus it, so it closed itself right after opening. The tray icons are drawn as PNGs at startup. Electrobun's `setImage` drops the template flag, so a state change recreates the tray.
- System facts come from `pmset`, `ioreg`, `ps` and `route`, polled every 5 seconds. Tasks are refreshed every 30 seconds through the app's server copy.
- App state (`showIn`, launch at login, the last section picked, the last update notified) is in `~/.earpiece/desktop.json`. Keys left by older versions (`sessions`, `awayMinutes`) are dropped on the next save. An unknown `showIn` falls back to `menu-bar`, so a bad edit can't hide both icons.
- Node is still required. Run setup opens Terminal with `npx earpiece`.
- To try it without touching your real setup, start it with `EARPIECE_HOME` pointing at a scratch folder and `EARPIECE_CLAUDE_CONFIG` at a copy of `claude_desktop_config.json`. `EARPIECE_DESKTOP_DRIVE=<file>` makes the app read steps from that file (click the tray icon, run script in one of its windows), which is how the windows were clicked through without a mouse.

Why Electrobun after the design said SwiftUI: everything the app needs from macOS is a command-line tool away, and a webview gets shadcn and the same TypeScript as the server. The cost is a polling loop instead of notifications, and a bundled webview runtime.

The macOS webview doesn't restyle an element when an attribute inside `:where()` changes, which broke selected tabs and switches. `index.css` redefines shadcn's `data-active`, `data-checked` and related variants as plain attribute selectors.

## The December 6 build

`app/build/*/Earpiece.app` had two tabs. **Tasks** was a sidebar of agents grouped by waiting, running and finished, with terminal output and a follow-up box. **Health** listed registration, server tool counts, binaries and whether Claude Desktop was running.

Health had the right checks in the wrong form: a page you visit instead of a status you see before leaving. Tasks rebuilt Orca for someone sitting at the Mac, which is the one time Earpiece isn't needed. This design keeps the checks and moves them to the menu bar. A Go out button with on-call mode (a `caffeinate` assertion, idle detection and an away report of what voice did) shipped in 0.3.0 and was removed after it.

## Limitations

- Closing a laptop lid sleeps the Mac unless it's on power with an external display. The app warns; it doesn't change `pmset`.
- If the Mac goes down, nothing tells your phone. A heartbeat to an outside notifier would, but that sends data off the machine. Not planned.
- The app can't see which Claude conversation is connected to this computer. Test from your phone covers it indirectly.
- Not signed with a Developer ID or notarized yet, so Gatekeeper blocks the DMG's app on first open. Right-click it and choose Open, or run `xattr -cr Earpiece.app`. `electrobun.config.ts` turns on signing and notarization when `ELECTROBUN_DEVELOPER_ID` is set. That needs a Developer ID Application certificate, and this Mac only has an Apple Development one.

## Pieces

- [x] Activity journal in `server.ts`, config key, tests for each outcome and clipping
- [x] `desktop/` Electrobun app, menu bar icon and status model
- [x] Status checklist
- [x] Test from your phone
- [x] Removed Go out, on-call mode and the away report; app opens on General with a not-set-up banner
- [x] Settings: voice command editor with check, then adapters, projects, instructions
- [x] DMG and app icon
- [x] UI pass on all three windows ([desktop-ui-pass.md](desktop-ui-pass.md))
- [x] Signing and notarization config, npm platform package and `earpiece app` ([desktop-distribution.md](desktop-distribution.md))
- [ ] Developer ID signing and notarization (needs a Developer ID Application certificate)

## Build from source

```bash
cd desktop
bun install
bun run dev
```

`bun run build` writes the app to `desktop/build/stable-macos-arm64/` and a DMG to `desktop/artifacts/`. Without `ELECTROBUN_DEVELOPER_ID` set the app is unsigned, so Gatekeeper blocks the DMG's copy; right-click it and choose Open. [Shipping the menu bar app through npm](desktop-distribution.md) covers signing.
