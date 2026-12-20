# Voice commands per project

A voice command can list projects with `projects`. With one, the command works on it without the user saying it. With several, the assistant picks one of them.

```yaml
commands:
  monorepo-task:
    description: Start a task in the monorepo.
    triggers: ["start a monorepo task to <prompt>"]
    projects: [monorepo]
    params: { prompt: What to build }
    tool: orca_start_task
    args: { prompt: "{prompt}" }

  ship-check:
    description: Check CI and open PRs.
    triggers: ["is <project> ready to ship"]
    projects: [monorepo, site]
    prompt: Call check_in on {project}, then tell me if CI is green and which PRs are open.
```

## Behavior

- Each entry is any nonblank string: a key under `projects`, an Orca repo name, ID or path, or a tmux project folder. It doesn't have to be in `projects`. Duplicates are a config error.
- One project: `{project}` is filled with it, and no param is exposed.
- Several projects: the tool gets a required `project` param whose `enum` is the list. A value outside the list is refused before anything runs. `{project}` is filled with the chosen one.
- When the tool accepts a `project` arg and `args` leaves it out, it is set to the project. That also satisfies tools that require `project`. An explicit `args.project` wins.
- Declaring a param named `project` on a command with `projects` is a config error.
- The tool description and the instructions list end with `Project: <name>.` or `Projects: <a>, <b>.`

## Desktop app

![ship-check in the Voice commands editor with my-app, site and api toggled on](../assets/screenshots/app-voice-commands.png)

![my-app under Projects, listing ship-check and my-app-task with Add existing command and New command](../assets/screenshots/app-projects.png)

- Voice commands editor: a Projects row under Description with a toggle pill per configured project, plus any listed project that isn't configured. A text field after the pills adds a repo that has no entry under Projects. None selected means any project. `{project}` shows as an insertable placeholder; a blank `project` argument shows where it comes from.
- Voice commands list: the subtitle shows the projects.
- Projects pane: a "Voice commands" group lists commands that include the selected project. Clicking one opens it in Voice commands; "New command" opens a draft with the project selected. "Add existing command" and the remove button on a row save that command right away, through the same `earpiece check` as any save.
- Renaming a project under Projects and saving renames it in every command's `projects` list too. A command that already lists the new name drops the old one. Inline lists keep their style. Removing a project leaves commands alone, since any repo name is valid.

## Checklist

- [x] Spec
- [x] Schema and server (`config.ts`, `server.ts`), config.schema.json
- [x] Desktop form, editor, projects group
- [x] Tests: server command tests, desktop command and config-edit tests
- [x] Docs: voice-commands.md, configuration.md, skills/earpiece/config.md
- [x] Free-text project in the editor
- [x] Add and remove existing commands from a project
- [x] Project rename carries into commands
