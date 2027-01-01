# Agent rules

Shared, always-on instructions for Claude Code, OpenCode, and Codex. Rules live
in `rules/` as plain Markdown; all three agents load the same files.

Use a rule for guidance that should apply in every session, such as coding
style and readability. Use a skill for instructions that should load only when
relevant.

## Install

```sh
pnpm rules:install
```

The installer does three things:

- links `~/.claude/rules/agent-tools` to this checkout's `rules/` directory;
- adds `~/.claude/rules/agent-tools/*.md` to OpenCode's `instructions` array in
  `~/.config/opencode/opencode.jsonc`;
- maintains a marked `agent-tools rules` block in `~/.codex/AGENTS.md`,
  regenerated from every `rules/*.md` file.

Claude loads user-level rules for every project. OpenCode loads the glob after
its `AGENTS.md` files. Neither copy needs to be updated when a rule file
changes; both read the files in this checkout. Codex only reads one global
`AGENTS.md`, so re-run `pnpm rules:install` after editing or adding a rule to
refresh its block. Everything outside the marked block, such as the RTK
reference, is preserved.

```sh
pnpm rules:install -- --dry-run
pnpm rules:install -- --uninstall
```

The installer backs up an existing OpenCode config to
`opencode.jsonc.agent-tools.bak` and an existing Codex `AGENTS.md` to
`AGENTS.md.agent-tools.bak` before editing them, preserving comments,
unrelated instructions, and other Codex content.

## Add a rule

Create another Markdown file in `rules/`:

```text
rules/
  general-coding.md
  testing.md
```

The OpenCode glob picks it up automatically. Claude follows the linked
directory, so it sees it too. Re-run `pnpm rules:install` so Codex's generated
block includes the new rule.

Keep shared rules plain Markdown. Claude-only `paths:` frontmatter would be
read as literal text by OpenCode; put path-scoped rules in a separate
Claude-only folder instead.

## Verify

- `opencode debug config` should show the `instructions` entry.
- In Claude Code, `/context all` should list the rule under memory files.
- `~/.codex/AGENTS.md` should contain the marked rules block and any existing
  RTK reference; start Codex in the project to load it.
- `pnpm rules:test` checks the symlink, JSONC editing, Codex block, idempotency,
  dry run, and uninstall behavior in a temporary home.

## Uninstall

```sh
pnpm rules:install -- --uninstall
```

This removes only the `agent-tools` symlink, the matching OpenCode instruction
entry, and the marked block in `~/.codex/AGENTS.md`. Other rules, instructions,
and Codex content are left alone.
