# Earpiece for macOS

A menu bar app that keeps the Mac reachable while you're away, shows when voice is acting on it, and tells you what happened when you come back. It also edits voice commands without hand-writing YAML.

Status: design. Nothing in this document is built yet. The Electrobun build under `app/` (ignored, no source) is an earlier attempt; see [The December 6 build](#the-december-6-build).

Mockups of the popover, the away report and the voice command editor: https://claude.ai/artifact/R54HtmS6BrTBXahLTtuDAv (private to the owner).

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

The menu bar icon shows whether a call would get through. Clicking it opens a popover with one checklist and one button.

| Check | Source | Fix offered |
|---|---|---|
| Mac stays awake | Existing assertions from `IOPMCopyAssertionsByProcess`, plus our own `PreventUserIdleSystemSleep` while on call | Hold an assertion. Warn that closing the lid sleeps the Mac unless it's on power with an external display |
| Power | `IOPSCopyPowerSourcesInfo` | Warn under 30% on battery |
| Online | `NWPathMonitor` | None |
| Claude Desktop running | `NSWorkspace` running apps, bundle `com.anthropic.claudefordesktop` | Open Claude |
| Earpiece registered | `claude_desktop_config.json` entry, same parser as setup | Run setup |
| Config valid | `node ~/.earpiece/app/dist/cli.js check` | Show the error with the YAML line |
| Config applied | Config mtime newer than Claude Desktop's launch time | Restart Claude Desktop (asks first; open conversations reload) |
| Last call from the assistant | Newest entry in the activity journal | Test the line |

**Go out** turns on on-call mode: holds the sleep assertion, starts the away clock and switches the icon. **Test the line** shows "Ask your phone: which Earpiece adapters are available?" and waits for a `bridge_adapters` entry in the journal. That's the only end-to-end check, because the app can't see which conversation is connected to this Mac. A green "Heard from your phone 12s ago" means the whole path works.

### While you're away: visible on the desk

The icon has four states: idle, on call, acting (a tool call in the last 10 seconds) and screen in use (a Freefall observation, decision or running task). Screen in use is the one that matters to someone at the desk, and to you when you wonder later whether a screenshot was taken. Clicking the icon during a call shows the live journal. No controls; the person at the desk shouldn't be able to answer for you.

### When you return: the away report

On-call mode ends when HID input resumes after at least 5 minutes idle (`CGEventSource.secondsSinceLastEventType`), or when you click **I'm back**. A window opens with what happened since **Go out**:

- Waiting on you, first. Agents in Orca or tmux whose state is waiting, from the app's own `tasks` call.
- Approved actions. Every call that ran with `confirmed: true`: what, when, which target.
- Started work. New tasks with agent, project, branch and current state. **Open in Orca** jumps to the worktree; tmux tasks get **Attach in Terminal**.
- Screen access. Count and times of observations and decisions. Screenshots aren't stored, so there's nothing to show beyond that.
- Refused and failed calls. Missing targets, approval refusals, errors. This is where a misheard request shows up.

Past reports stay in a list, one per on-call session.

### At the desk: shaping what voice can do

A Settings window, rarely opened.

- **Voice commands.** A form per command: description, triggers, params, and either a prompt or a tool with args. The tool picker lists real tools from the app's own server with their `[read-only]` and `[needs user approval]` tags. Validation runs `earpiece check` against a temp copy before saving. Save writes `config.yaml` with comments kept (the `yaml` package's document API, through a small Node helper), then offers the restart.
- **Adapters.** Each adapter with its actions and binary path. Freefall on/off with the screen-access warning from [freefall.md](freefall.md).
- **Projects.** `defaultAgent`, `launchCommand` and `worktreeRoot` per project.
- **Instructions.** The `instructions` text and `instructionsMode`.
- **General.** Launch at login (`SMAppService.mainApp`), away threshold, journal retention.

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
                        ── spawns ── earpiece serve (own copy, read-only calls: tasks, bridge_adapters, tools/list)
                        ── runs ──── earpiece check
```

### Server change: the activity journal

The one change to the Node server, and useful without the app. After each `tools/call`, `server.ts` appends one JSON line to `~/.earpiece/activity.jsonl` (`activityFile` in config, file mode 0600):

```json
{"at":"2026-12-19T14:02:11.204Z","pid":22140,"tool":"orca_start_task","adapter":"orca","readOnly":false,"needsApproval":false,"confirmed":null,"args":{"project":"my-app","name":"checkout-500","prompt":"Find why checkout returns 500…"},"outcome":"ok","ms":3120,"images":0}
```

- `outcome` is `ok`, `error`, `refused` (approval missing) or `invalid` (bad arguments).
- String args are clipped to 200 characters. Image content is counted, never written.
- `pid` separates Claude Desktop's server from the app's own copy, whose calls are skipped in reports.
- Rotates to `activity.1.jsonl` at 5 MB. Append-only lines, so no lock is needed.
- A write failure never fails the tool call.

### App

- SwiftUI, macOS 14+. `MenuBarExtra(.window)`, a `Settings` scene and one `Window` for reports. `LSUIElement`, so no Dock icon.
- File watching with `DispatchSource` on `~/.earpiece`.
- The app's server copy runs over stdio with a minimal JSON-RPC client in Swift. It's restarted when the config changes.
- Source in `macos/` in this repo, built with `xcodebuild`. Distributed as a notarized DMG and linked from the README once it works.
- Node is still required. The app finds it the way setup does, and if Earpiece isn't installed, it runs `npx earpiece --yes --no-install` in a visible log sheet.

Why native instead of the Electrobun build: the app lives in the menu bar all day, and needs power assertions, `NSWorkspace`, HID idle time and `SMAppService`. Those are direct calls in Swift and bridges in a webview runtime.

## The December 6 build

`app/build/*/Earpiece.app` had two tabs. **Tasks** was a sidebar of agents grouped by waiting, running and finished, with terminal output and a follow-up box. **Health** listed registration, server tool counts, binaries and whether Claude Desktop was running.

Health had the right checks in the wrong form: a page you visit instead of a status you see before leaving. Tasks rebuilt Orca for someone sitting at the Mac, which is the one time Earpiece isn't needed. This design keeps the checks, moves them to the menu bar, and swaps the task viewer for a report of what voice did.

## Limitations

- Closing a laptop lid sleeps the Mac unless it's on power with an external display. The app warns; it doesn't change `pmset`.
- If the Mac goes down, nothing tells your phone. A heartbeat to an outside notifier would, but that sends data off the machine. Not planned.
- The app can't see which Claude conversation is connected to this computer. Test the line covers it indirectly.
- The away report only covers calls made after the journal ships.

## Pieces

- [ ] Activity journal in `server.ts`, config key, tests for each outcome and clipping
- [ ] `macos/` Xcode project, menu bar icon and status model
- [ ] Go-out checklist and on-call mode
- [ ] Test the line
- [ ] Away report and history
- [ ] Settings: voice command editor with check, then adapters, projects, instructions
- [ ] Signing, notarization, DMG, README section
