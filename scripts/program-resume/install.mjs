#!/usr/bin/env node
/**
 * Register the OSC 7577 reporters with Claude Code and OpenCode.
 *
 *   node scripts/program-resume/install.mjs
 *   node scripts/program-resume/install.mjs --dry-run
 *   node scripts/program-resume/install.mjs --uninstall
 *
 * The Claude reporter is a SessionStart hook. The OpenCode reporter is a TUI
 * plugin listed in tui.json. Both point at files in this checkout, so editing
 * the checkout changes what runs; re-run this script if the checkout moves.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const CLAUDE_HOOK = path.join(HERE, 'claude/session-start.sh')
const OPENCODE_PLUGIN = path.join(HERE, 'opencode/tui.js')

const CLAUDE_MARKER = 'scripts/program-resume/claude/session-start.sh'
const OPENCODE_MARKER = 'program-resume/opencode/tui.js'
const LEGACY_REX_HOOK = 'rex __internal session-start'

function usage() {
  console.log(`Register the OSC 7577 reporters with Claude Code and OpenCode.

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

function readJson(file, fallback) {
  try {
    const text = fs.readFileSync(file, 'utf8')
    return JSON.parse(text)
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

  const temporary = `${file}.tmp.${process.pid}`
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`)
  fs.renameSync(temporary, file)
}

function shellQuote(value) {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function hookCommand() {
  return `CLAUDE_AGENT_PID="$PPID" /bin/sh ${shellQuote(CLAUDE_HOOK)}`
}

function isOurHook(hook) {
  return (
    typeof hook?.command === 'string' && hook.command.includes(CLAUDE_MARKER)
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

function updateTuiConfig(config, { uninstall }) {
  const plugins = Array.isArray(config.plugin) ? config.plugin : []

  if (config.plugin !== undefined && !Array.isArray(config.plugin)) {
    throw new Error("tui.json's plugin field must be an array")
  }

  const cleaned = plugins.filter(
    (entry) => !String(entry).includes(OPENCODE_MARKER),
  )

  if (!uninstall) {
    cleaned.push(pathToFileURL(OPENCODE_PLUGIN).href)
  }

  config.plugin = cleaned

  return config
}

function printPlan(label, file, before, after, dryRun) {
  const changed = JSON.stringify(before) !== JSON.stringify(after)
  const verb = !changed ? 'unchanged' : dryRun ? 'would update' : 'updated'
  console.log(`${verb} ${label}: ${file}`)
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const claudeFile = path.join(args.home, '.claude/settings.json')
  const tuiFile = path.join(args.home, '.config/opencode/tui.json')

  const settingsBefore = readJson(claudeFile, {})
  const settingsAfter = updateClaudeSettings(
    JSON.parse(JSON.stringify(settingsBefore)),
    args,
  )
  const tuiBefore = readJson(tuiFile, {})
  const tuiAfter = updateTuiConfig(JSON.parse(JSON.stringify(tuiBefore)), args)

  printPlan(
    'Claude settings',
    claudeFile,
    settingsBefore,
    settingsAfter,
    args.dryRun,
  )
  printPlan('OpenCode TUI config', tuiFile, tuiBefore, tuiAfter, args.dryRun)

  if (args.dryRun) return

  writeJson(claudeFile, settingsAfter, args.dryRun)
  writeJson(tuiFile, tuiAfter, args.dryRun)
  console.log(
    args.uninstall
      ? 'Removed the program-resume hook and plugin entries.'
      : 'Installed the program-resume hook and plugin entries.',
  )
  console.log(`Claude hook: ${CLAUDE_HOOK}`)
  console.log(`OpenCode plugin: ${OPENCODE_PLUGIN}`)
}

try {
  main()
} catch (error) {
  console.error(`program-resume install failed: ${error.message}`)
  process.exit(1)
}
