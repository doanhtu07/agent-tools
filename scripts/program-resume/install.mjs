#!/usr/bin/env node
/**
 * Register the OSC 7577 reporters with Claude Code, OpenCode, and Codex.
 *
 *   node scripts/program-resume/install.mjs
 *   node scripts/program-resume/install.mjs --dry-run
 *   node scripts/program-resume/install.mjs --uninstall
 *
 * The Claude and Codex reporters are SessionStart hooks. The OpenCode reporter
 * is a TUI-only plugin directory listed in cli.json. All point at files in this
 * checkout, so editing the checkout changes what runs; re-run this script if
 * the checkout moves.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { applyEdits, modify, parse } from 'jsonc-parser'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLAUDE_HOOK = path.join(HERE, 'claude/session-start.sh')
const CODEX_HOOK = path.join(HERE, 'codex/session-start.sh')
const OPENCODE_PLUGIN_DIR = path.join(HERE, 'opencode')
const OPENCODE_PLUGIN_FILE = path.join(OPENCODE_PLUGIN_DIR, 'tui.js')

const CLAUDE_MARKER = 'scripts/program-resume/claude/session-start.sh'
const CODEX_MARKER = 'scripts/program-resume/codex/session-start.sh'
const OPENCODE_MARKER = 'program-resume/opencode'
const LEGACY_REX_HOOK = 'rex __internal session-start'

function usage() {
  console.log(`Register the OSC 7577 reporters with Claude Code, OpenCode, and Codex.

Usage
  node scripts/program-resume/install.mjs [options]

Options
  --home <dir>    use this home instead of $HOME (tests)
  --dry-run       print changes without writing
  --uninstall     remove this checkout's hook and plugin entries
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

function readText(file, fallback) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw new Error(`cannot read ${file}: ${error.message}`)
  }
}

function parseJsonc(file, text) {
  const errors = []
  const value = parse(text, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  })

  if (errors.length > 0) {
    throw new Error(`cannot parse ${file}`)
  }

  return value
}

function writeText(file, text, dryRun) {
  if (dryRun) return

  fs.mkdirSync(path.dirname(file), { recursive: true })

  const backup = `${file}.program-resume.bak`

  if (fs.existsSync(file) && !fs.existsSync(backup)) {
    fs.copyFileSync(file, backup)
  }

  fs.writeFileSync(file, text)
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return fallback
    throw new Error(`cannot read ${file}: ${error.message}`)
  }
}

function writeJson(file, value, dryRun) {
  if (dryRun) return

  fs.mkdirSync(path.dirname(file), { recursive: true })

  const backup = `${file}.program-resume.bak`

  if (fs.existsSync(file) && !fs.existsSync(backup)) {
    fs.copyFileSync(file, backup)
  }

  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)
}

function shellQuote(value) {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function hookCommand() {
  return `CLAUDE_AGENT_PID="$PPID" /bin/sh ${shellQuote(CLAUDE_HOOK)}`
}

function codexHookCommand() {
  return `CODEX_AGENT_PID="$PPID" /bin/sh ${shellQuote(CODEX_HOOK)}`
}

function isOurHook(hook) {
  return (
    typeof hook?.command === 'string' && hook.command.includes(CLAUDE_MARKER)
  )
}

function isOurCodexHook(hook) {
  return (
    typeof hook?.command === 'string' && hook.command.includes(CODEX_MARKER)
  )
}

function isLegacyRexHook(hook) {
  return (
    typeof hook?.command === 'string' && hook.command.includes(LEGACY_REX_HOOK)
  )
}

function updateClaudeSettings(settings, { uninstall }) {
  settings.hooks ??= {}

  const groups = Array.isArray(settings.hooks.SessionStart)
    ? settings.hooks.SessionStart
    : []

  if (
    !Array.isArray(settings.hooks.SessionStart) &&
    settings.hooks.SessionStart !== undefined
  ) {
    throw new Error('settings.hooks.SessionStart must be an array')
  }

  const cleaned = []

  for (const group of groups) {
    const hooks = Array.isArray(group?.hooks)
      ? group.hooks.filter((hook) => !isOurHook(hook) && !isLegacyRexHook(hook))
      : []
    if (hooks.length) cleaned.push({ ...group, hooks })
  }

  if (!uninstall) {
    cleaned.push({
      hooks: [{ type: 'command', command: hookCommand(), timeout: 5 }],
    })
  }

  if (cleaned.length) {
    settings.hooks.SessionStart = cleaned
  } else {
    delete settings.hooks.SessionStart
  }

  if (Object.keys(settings.hooks).length === 0) delete settings.hooks

  return settings
}

function updateCodexHooks(hooks, { uninstall }) {
  hooks.hooks ??= {}

  const groups = Array.isArray(hooks.hooks.SessionStart)
    ? hooks.hooks.SessionStart
    : []

  if (
    !Array.isArray(hooks.hooks.SessionStart) &&
    hooks.hooks.SessionStart !== undefined
  ) {
    throw new Error('Codex hooks.json SessionStart must be an array')
  }

  const cleaned = []

  for (const group of groups) {
    const entries = Array.isArray(group?.hooks)
      ? group.hooks.filter((hook) => !isOurCodexHook(hook))
      : []

    if (entries.length) cleaned.push({ ...group, hooks: entries })
  }

  if (!uninstall) {
    cleaned.push({
      hooks: [{ type: 'command', command: codexHookCommand(), timeout: 5 }],
    })
  }

  if (cleaned.length) {
    hooks.hooks.SessionStart = cleaned
  } else {
    delete hooks.hooks.SessionStart
  }

  if (Object.keys(hooks.hooks).length === 0) delete hooks.hooks

  return hooks
}

function updateCliConfig(file, { uninstall }) {
  const before = readText(file, '{}\n')
  const config = parseJsonc(file, before)

  if (config.plugins !== undefined && !Array.isArray(config.plugins)) {
    throw new Error("cli.json's plugins field must be an array")
  }

  if (uninstall && config.plugins === undefined) {
    return { file, before, after: before }
  }

  const current = Array.isArray(config.plugins) ? config.plugins : []
  const cleaned = current.filter(
    (entry) => !String(entry).includes(OPENCODE_MARKER),
  )

  if (!uninstall) {
    cleaned.push(OPENCODE_PLUGIN_DIR)
  }

  if (JSON.stringify(current) === JSON.stringify(cleaned)) {
    return { file, before, after: before }
  }

  const edits = modify(before, ['plugins'], cleaned, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' },
  })

  return { file, before, after: applyEdits(before, edits) }
}

// Older installs used tui.json, which OpenCode ignores for TUI-only plugins.
// Remove only our entry so unrelated configuration stays intact.
function updateLegacyTuiConfig(file) {
  if (!fs.existsSync(file)) return null

  const before = readText(file, '{}\n')
  const config = parseJsonc(file, before)

  if (config.plugin === undefined) {
    return { file, before, after: before }
  }

  if (!Array.isArray(config.plugin)) {
    throw new Error("tui.json's plugin field must be an array")
  }

  const cleaned = config.plugin.filter(
    (entry) => !String(entry).includes(OPENCODE_MARKER),
  )

  if (JSON.stringify(config.plugin) === JSON.stringify(cleaned)) {
    return { file, before, after: before }
  }

  const edits = modify(before, ['plugin'], cleaned, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: '\n' },
  })

  return { file, before, after: applyEdits(before, edits) }
}

function printPlan(label, { file, before, after }, dryRun) {
  const changed = before !== after
  const verb = !changed ? 'unchanged' : dryRun ? 'would update' : 'updated'
  console.log(`${verb} ${label}: ${file}`)
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const claudeFile = path.join(args.home, '.claude/settings.json')
  const codexFile = path.join(args.home, '.codex/hooks.json')
  const cliFile = path.join(args.home, '.config/opencode/cli.json')
  const tuiFile = path.join(args.home, '.config/opencode/tui.json')

  const claudeExists = fs.existsSync(claudeFile)
  const codexExists = fs.existsSync(codexFile)
  const cliExists = fs.existsSync(cliFile)

  const settingsBefore = readJson(claudeFile, {})
  const settingsAfter = updateClaudeSettings(
    JSON.parse(JSON.stringify(settingsBefore)),
    args,
  )

  const hooksBefore = readJson(codexFile, {})
  const hooksAfter = updateCodexHooks(
    JSON.parse(JSON.stringify(hooksBefore)),
    args,
  )

  const cliPlan = updateCliConfig(cliFile, args)
  const tuiPlan = updateLegacyTuiConfig(tuiFile)

  printPlan(
    'Claude settings',
    {
      file: claudeFile,
      before: JSON.stringify(settingsBefore),
      after: JSON.stringify(settingsAfter),
    },
    args.dryRun,
  )
  printPlan(
    'Codex hooks',
    {
      file: codexFile,
      before: JSON.stringify(hooksBefore),
      after: JSON.stringify(hooksAfter),
    },
    args.dryRun,
  )
  printPlan('OpenCode CLI config', cliPlan, args.dryRun)

  if (tuiPlan) printPlan('Legacy tui.json', tuiPlan, args.dryRun)

  if (args.dryRun) return

  if (claudeExists || !args.uninstall) {
    writeJson(claudeFile, settingsAfter, args.dryRun)
  }

  if (codexExists || !args.uninstall) {
    writeJson(codexFile, hooksAfter, args.dryRun)
  }

  if (cliExists || !args.uninstall) {
    writeText(cliPlan.file, cliPlan.after, args.dryRun)
  }

  if (tuiPlan && tuiPlan.before !== tuiPlan.after) {
    writeText(tuiPlan.file, tuiPlan.after, args.dryRun)
  }

  console.log(
    args.uninstall
      ? 'Removed the program-resume hook and plugin entries.'
      : 'Installed the program-resume hook and plugin entries.',
  )
  console.log(`Claude hook: ${CLAUDE_HOOK}`)
  console.log(`Codex hook: ${CODEX_HOOK}`)
  console.log(`OpenCode plugin: ${OPENCODE_PLUGIN_FILE}`)
}

try {
  main()
} catch (error) {
  console.error(`program-resume install failed: ${error.message}`)
  process.exit(1)
}
