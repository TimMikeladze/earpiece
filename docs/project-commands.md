# Voice commands per project

A voice command can name a project with `project`. The command then works on that project without the user saying it.

```yaml
commands:
  monorepo-task:
    description: Start a task in the monorepo.
    triggers: ["start a monorepo task to <prompt>"]
    project: monorepo
    params: { prompt: What to build }
    tool: orca_start_task
    args: { prompt: "{prompt}" }
```

## Behavior

- `project` is any nonblank string: a key under `projects`, an Orca repo name, ID or path, or a tmux project folder. It doesn't have to be in `projects`.
- `{project}` in `prompt` and string `args` is filled with it without declaring a param.
- When the tool accepts a `project` arg and `args` leaves it out, it is preset to `project`. That also satisfies tools that require `project`. An explicit `args.project` wins.
- Declaring a param named `project` on a command with `project` is a config error.
- The tool description and the instructions list end with `Project: <name>.`

## Desktop app

- Voice commands editor: a Project picker under Description, listing configured projects, "Any project" and the command's current value if it isn't configured. `{project}` shows as an insertable placeholder; a blank `project` argument shows the project as its placeholder.
- Voice commands list: the subtitle shows the project.
- Projects pane: a "Voice commands" group lists commands for the selected project. Clicking one opens it in Voice commands; "New command" opens a draft with the project filled in.

## Checklist

- [x] Spec
- [x] Schema and server (`config.ts`, `server.ts`), config.schema.json
- [x] Desktop form, editor, projects group
- [x] Tests: server command test, desktop command and config-edit tests
- [x] Docs: voice-commands.md, configuration.md, skills/earpiece/config.md
