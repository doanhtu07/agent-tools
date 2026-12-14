# Agent rules

Shared, always-on instructions for Claude Code and OpenCode. Rules live in
`rules/` as plain Markdown; both agents load the same files.

Use a rule for guidance that should apply in every session, such as coding
style and readability. Use a skill for instructions that should load only when
relevant.

## Install

```sh
pnpm rules:install
```

The installer does two things:

- links `~/.claude/rules/agent-tools` to this checkout's `rules/` directory;
- adds `~/.claude/rules/agent-tools/*.md` to OpenCode's `instructions` array in
  `~/.config/opencode/opencode.jsonc`.

Claude loads user-level rules for every project. OpenCode loads the glob after
its `AGENTS.md` files. Neither copy needs to be updated when a rule file
changes; both read the files in this checkout.

```sh
pnpm rules:install -- --dry-run
pnpm rules:install -- --uninstall
```

The installer backs up an existing OpenCode config to
`opencode.jsonc.agent-tools.bak` before editing it, and preserves comments and
unrelated instructions.

## Add a rule

Create another Markdown file in `rules/`:

```text
rules/
  general-coding.md
  testing.md
```

The OpenCode glob picks it up automatically. Claude follows the linked
directory, so it sees it too.

Keep shared rules plain Markdown. Claude-only `paths:` frontmatter would be
read as literal text by OpenCode; put path-scoped rules in a separate
Claude-only folder instead.

## Verify

- `opencode debug config` should show the `instructions` entry.
- In Claude Code, `/context all` should list the rule under memory files.
- `pnpm rules:test` checks the symlink, JSONC editing, idempotency, dry run,
  and uninstall behavior in a temporary home.

## Uninstall

```sh
pnpm rules:install -- --uninstall
```

This removes only the `agent-tools` symlink and the matching OpenCode
instruction entry. Other rules and instructions are left alone.
