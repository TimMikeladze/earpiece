# Desktop UI pass

A second pass over the three windows of the [menu bar app](macos-app.md), after using the first build. The behavior stays the same; layout, save flow and feedback change.

## Problems in the first build

- Settings put five web-style segmented tabs over a narrow left column, so most of a 1000 px window was empty.
- Every tab had its own Save button and no unsaved state. Switching voice commands dropped edits without a word.
- General settings that live in `desktop.json` (away threshold, login item) still waited for Save, though nothing needs checking.
- Placeholder mistakes (`{project}` without a `project` param) only showed up as an `earpiece check` error after Save.
- Adapters listed actions as one comma-joined line. Projects were stacked cards with every field open.
- The popover gave all eight checks the same weight, so a single failing check was easy to miss.
- The away report showed every empty section at full size.

## Settings

- Sidebar navigation in the style of macOS System Settings, under the traffic lights, with icons and counts. The sidebar top is a drag region.
- Each pane has a title, one line on what it changes, and grouped sections (rounded cards with rows).
- App settings (away threshold, launch at login) save on change. Freefall's switch saves on change too, since it's one key; it still runs `earpiece check`.
- Config panes (voice commands, projects, instructions) keep a draft. A bar at the bottom shows "Unsaved changes", Revert and Save. Cmd+S saves.
- Voice commands: search, a mode icon and an unsaved dot per row. Drafts are kept per command while you switch. The editor groups Command, Listen for and Then, offers the declared params as insert buttons in the prompt, warns about undeclared and unused placeholders before Save, and shows the YAML the save will write.
- Projects: list and editor like voice commands, with duplicate-key checks.
- Adapters: one card per adapter with each action as a tool chip coloured by its tag (read-only, needs approval, changes things).
- Instructions: Append / Replace as a segmented control, a warning when Replace is picked, and an editor that fills the pane.
- General: a config file row with Open and Show in Finder.

`formToCommand` and `argValue` move to `src/shared/command.ts` so the webview can render the YAML preview with the same code the save uses.

## Popover

- Problems first. Checks sort fail, warn, ok; ok checks collapse to one line each.
- Go out reads "Go out anyway" when a check fails.
- On call shows the elapsed time and counts for calls, waiting and running.

## Away report

- A row of counts under the heading.
- Empty sections fold into one "Nothing to report" line instead of a heading each.

## Preview without the app

`bun run preview:ui` serves the webview with a mock RPC (`src/mainview/dev/mock-rpc.ts`). See [macos-app.md](macos-app.md) for its options.

## Found while checking in the app

Selection backgrounds with `transition-colors` stayed on the old item when the window wasn't frontmost: WebKit doesn't advance CSS transitions in an occluded window, so the computed colour lagged the class. The sidebar, list rows and segmented controls switch state without a transition.

## Checklist

- [x] Spec
- [x] Settings shell and General
- [x] Voice commands
- [x] Projects, adapters, instructions
- [x] Popover
- [x] Away report
- [x] Mock preview and browser check
- [x] Real app check
