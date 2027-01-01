#!/usr/bin/env node
/**
 * Install the shared agent rules in `rules/` for Claude Code, OpenCode, and
 * Codex.
 *
 *   node scripts/agent-rules/install.mjs
 *   node scripts/agent-rules/install.mjs --dry-run
 *   node scripts/agent-rules/install.mjs --uninstall
 *
 * Claude reads `~/.claude/rules/` for every project; a directory symlink lets
 * it see this checkout's rules. OpenCode reads the same files through its
 * `instructions` array. Codex reads one global `~/.codex/AGENTS.md`, so the
 * installer manages a marked block containing the concatenated rule files and
 * preserves the rest of the file (such as the RTK reference).
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { applyEdits, modify, parse } from 'jsonc-parser'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const RULES_DIR = path.join(ROOT, 'rules')

const CLAUDE_RULE_LINK = 'agent-tools'
const OPENCODE_INSTRUCTION = '~/.claude/rules/agent-tools/*.md'
const CODEX_START = '<!-- agent-tools rules start -->'
const CODEX_END = '<!-- agent-tools rules end -->'

function usage() {
  console.log(`Install the shared agent rules for Claude Code, OpenCode, and Codex.

Usage
  node scripts/agent-rules/install.mjs [options]

Options
  --home <dir>    use this home instead of $HOME (tests)
  --dry-run       print changes without writing
  --uninstall     remove the Claude symlink, OpenCode entry, and Codex block
  -h, --help      this text
`)
}

function parseArgs(argv) {
  const args = { home: os.homedir(), dryRun: false, uninstall: false }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]

    if (arg === '--home') {
      const value = argv[++i]
      if (!value) throw new Error('--home needs a directory')
      args.home = path.resolve(value)
    } else if (arg === '--dry-run') {
      args.dryRun = true
    } else if (arg === '--uninstall') {
      args.uninstall = true
    } else if (arg === '-h' || arg === '--help') {
      usage()
      process.exit(0)
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }

  return args
}

function linkTarget(link) {
  try {
    return fs.readlinkSync(link)
  } catch {
    return undefined
  }
}

function updateClaudeLink(home, { dryRun, uninstall }) {
  const rulesDir = path.join(home, '.claude/rules')
  const link = path.join(rulesDir, CLAUDE_RULE_LINK)
  const current = linkTarget(link)

  if (uninstall) {
    if (current === undefined) {
      console.log(`unchanged Claude rules link: ${link}`)
      return
    }

    if (path.resolve(path.dirname(link), current) !== RULES_DIR) {
      throw new Error(`${link} points elsewhere; remove it manually`)
    }

    if (!dryRun) fs.unlinkSync(link)

    console.log(
      `${dryRun ? 'would remove' : 'removed'} Claude rules link: ${link}`,
    )
    return
  }

  if (current !== undefined) {
    if (path.resolve(path.dirname(link), current) === RULES_DIR) {
      console.log(`unchanged Claude rules link: ${link}`)
      return
    }

    throw new Error(`${link} points elsewhere; remove it manually`)
  }

  if (fs.existsSync(link)) {
    throw new Error(`${link} already exists and is not a symlink`)
  }

  if (!dryRun) {
    fs.mkdirSync(rulesDir, { recursive: true })
    fs.symlinkSync(RULES_DIR, link, 'dir')
  }

  console.log(`${dryRun ? 'would link' : 'linked'} Claude rules: ${link}`)
}

function openCodeConfigPath(home) {
  const dir = path.join(home, '.config/opencode')

  for (const name of ['opencode.jsonc', 'opencode.json']) {
    const file = path.join(dir, name)

    if (fs.existsSync(file)) return file
  }

  return path.join(dir, 'opencode.jsonc')
}

function updateOpenCodeConfig(home, { dryRun, uninstall }) {
  const file = openCodeConfigPath(home)

  if (!fs.existsSync(file)) {
    if (uninstall) {
      console.log(`unchanged OpenCode instructions: ${file}`)
      return
    }

    if (!dryRun) fs.mkdirSync(path.dirname(file), { recursive: true })
  }

  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '{}\n'

  const errors = []
  const config = parse(text, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  })

  if (errors.length > 0) {
    throw new Error(`cannot parse ${file}`)
  }

  if (
    config.instructions !== undefined &&
    !Array.isArray(config.instructions)
  ) {
    throw new Error(`${file}'s instructions field must be an array`)
  }

  const current = Array.isArray(config.instructions) ? config.instructions : []
  const cleaned = current.filter((entry) => entry !== OPENCODE_INSTRUCTION)

  if (!uninstall) cleaned.push(OPENCODE_INSTRUCTION)

  if (JSON.stringify(current) === JSON.stringify(cleaned)) {
    console.log(`unchanged OpenCode instructions: ${file}`)
    return
  }

  const edits = modify(text, ['instructions'], cleaned, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' },
  })
  const next = applyEdits(text, edits)

  if (!dryRun) {
    const backup = `${file}.agent-tools.bak`

    if (fs.existsSync(file) && !fs.existsSync(backup)) {
      fs.copyFileSync(file, backup)
    }

    fs.writeFileSync(file, next)
  }

  console.log(
    `${dryRun ? 'would update' : 'updated'} OpenCode instructions: ${file}`,
  )
}

function renderRulesBlock() {
  const entries = fs
    .readdirSync(RULES_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort()

  const sections = entries.map((name) => {
    const content = fs.readFileSync(path.join(RULES_DIR, name), 'utf8').trim()

    return `<!-- source: rules/${name} -->\n\n${content}`
  })

  return [CODEX_START, ...sections, CODEX_END].join('\n\n')
}

function updateCodexAgents(home, { dryRun, uninstall }) {
  const file = path.join(home, '.codex/AGENTS.md')
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const start = before.indexOf(CODEX_START)
  const end = before.indexOf(CODEX_END)

  if ((start === -1) !== (end === -1)) {
    throw new Error(`${file} has an incomplete agent-tools rules block`)
  }

  let after = before

  if (uninstall) {
    if (start === -1) {
      console.log(`unchanged Codex rules: ${file}`)
      return
    }

    after = `${before.slice(0, start)}${before.slice(end + CODEX_END.length)}`
    after = after
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+/, '')
      .trimEnd()
    if (after) after += '\n'
  } else {
    const block = renderRulesBlock()

    if (start !== -1) {
      after = `${before.slice(0, start)}${block}${before.slice(
        end + CODEX_END.length,
      )}`
    } else if (before.trim()) {
      after = `${before.trimEnd()}\n\n${block}\n`
    } else {
      after = `${block}\n`
    }
  }

  if (after === before) {
    console.log(`unchanged Codex rules: ${file}`)
    return
  }

  if (!dryRun) {
    fs.mkdirSync(path.dirname(file), { recursive: true })

    const backup = `${file}.agent-tools.bak`

    if (fs.existsSync(file) && !fs.existsSync(backup)) {
      fs.copyFileSync(file, backup)
    }

    fs.writeFileSync(file, after)
  }

  console.log(
    `${uninstall ? 'removed' : dryRun ? 'would update' : 'updated'} Codex rules: ${file}`,
  )
}

function main() {
  const args = parseArgs(process.argv.slice(2))

  updateClaudeLink(args.home, args)
  updateOpenCodeConfig(args.home, args)
  updateCodexAgents(args.home, args)
}

try {
  main()
} catch (error) {
  console.error(`agent-rules install failed: ${error.message}`)
  process.exit(1)
}
