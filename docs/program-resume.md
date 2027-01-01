# Program resume (OSC 7577)

Restores agent conversations after a terminal, core, or machine restart.

Rex and herdr-core implement the same [Program Resume Protocol](https://www.superlogical.com/rex/docs/build/program-resume):
a program writes an authenticated OSC 7577 sequence telling the terminal how
to start itself again. herdr applies the record to kept terminals; Rex applies
it only when a resume rule trusts the command.

The reporters live here because they are terminal-agnostic: the same Claude
and Codex hooks and OpenCode plugin work under Rex and herdr.

## What is installed

| Agent       | Reporter                                         | Registration                                    |
| ----------- | ------------------------------------------------ | ----------------------------------------------- |
| Claude Code | `scripts/program-resume/claude/session-start.sh` | `~/.claude/settings.json` → `SessionStart` hook |
| Codex       | `scripts/program-resume/codex/session-start.sh`  | `~/.codex/hooks.json` → `SessionStart` hook     |
| OpenCode    | `scripts/program-resume/opencode/tui.js`         | `~/.config/opencode/cli.json` → `plugins`       |

All read `OSC7577_TOKEN`, which only resume-capable terminals set. In any
other terminal they do nothing.

Claude does not implement OSC 7577 itself, so the hook reports on its behalf:

```text
claude --resume <session-id>
```

Codex does implement OSC 7577, but its native report uses the absolute path to
the Codex executable, which Rex 1.0.1 can reject with `no_rule`. The hook
reports the bare command that Rex's built-in `codex` rule trusts:

```text
codex resume <session-id>
```

Codex loads the hook from `~/.codex/hooks.json`. If Codex asks you to trust the
hook on first use, approve it once (for example through `/hooks`).

OpenCode 2.5 still removes `OSC7577_TOKEN` from its environment before plugins
load, so the plugin reads the token from the process's startup environment
(`/proc/<pid>/environ` on Linux, `ps eww` on macOS). It reports the root session
on screen:

```text
opencode --session <session-id>
```

## Install

From this repository:

```sh
node scripts/program-resume/install.mjs
```

It is idempotent and preserves unrelated hooks and plugins. Before writing it
backs up each file to `*.program-resume.bak`. For Codex it merges the
`SessionStart` hook into `~/.codex/hooks.json` without touching entries such as
RTK's `PreToolUse` hook. It also removes the old `rex __internal session-start`
hook, because the generic hook replaces it, and removes a stale entry from the
old `tui.json` location.

OpenCode TUI-only plugins belong in `cli.json` under `plugins`, and the entry
must be a **directory**. The installer adds
`scripts/program-resume/opencode`, whose root `tui.js` is the plugin part.

```sh
node scripts/program-resume/install.mjs --dry-run   # show what would change
node scripts/program-resume/install.mjs --uninstall # remove these entries
```

The entries point at this checkout. If you move the checkout, run the installer
again. Re-running after edits is not required for the code itself; only the
absolute path matters.

## Rex

Rex's built-in `claude` rule trusts `claude --resume <id>`, so the generic
Claude hook needs no Rex configuration.

Rex's built-in `opencode` rule trusts `opencode --session <id>`. A detection
fallback for OpenCode TUIs without this plugin lives in the dotfiles'
`rex/init.lua` and resumes them with `opencode --continue`.

To inspect a pane's record from inside Rex:

```sh
rex block call -b "$REX_BLOCK" program_resume_records
```

A trusted record is what a restart would run. See the
[Rex resume rules](https://www.superlogical.com/rex/docs/customize/resume-rules)
for trust, flag filtering, and `untrusted_reason` values.

## Herdr

Herdr accepts a report for a kept terminal. A restart (`hc server restart`) or
update does not kill the program at all; the report matters after a crash,
reboot, or `hc server stop` followed by `hc server start`.

A pane that never resumed was either not kept or had no report. Use
`hc get <terminal>` and check `keep`; there is no CLI command for the record in
herdr-core 0.1.23.

For a scratch end-to-end test, use an isolated core so the live terminals are
untouched:

```sh
export HC_SESSION=resume-test-$$
export XDG_CONFIG_HOME=$(mktemp -d)/config
export XDG_STATE_HOME=$(mktemp -d)/state
export XDG_DATA_HOME=$(mktemp -d)/data
hc run --keep --name agent --cwd /tmp/resume-test claude
hc server stop
hc server start
hc read agent
```

## Limits

- Claude Code is reported as `claude --resume <id>` without the original
  `--model` or permission flags. Settings from `~/.claude/settings.json` still
  apply.
- Codex is reported as `codex resume <id>` without the original flags. Its
  native reporter may also write a record; this hook exists so the resume
  command matches Rex's built-in rule by name.
- OpenCode is reported as `opencode --session <id>`; `--server` and
  `--standalone` are not preserved. Rex's built-in rule trusts only the plain
  form.
- OpenCode's plugin reports the root session when a subagent is on screen.
- Multiple panes in the same directory each report their own session; the
  detection fallback (`--continue`) cannot distinguish them.
- Windows reporters are not included yet.
- The token must not be logged or sent off the machine. The reporters write the
  MAC, never the token.

## Tests

```sh
pnpm resume:test
```

The tests cover the protocol example, the Claude and Codex hooks' reports and
MAC, the OpenCode plugin's session/clear reports, and the installer's merge,
idempotency, backup, and uninstall behavior.
