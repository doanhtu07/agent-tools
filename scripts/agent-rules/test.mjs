#!/usr/bin/env node
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { parse } from 'jsonc-parser'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const INSTALLER = path.join(HERE, 'install.mjs')
const ROOT = path.resolve(HERE, '../..')
const RULES_DIR = path.join(ROOT, 'rules')
const INSTRUCTION = '~/.claude/rules/agent-tools/*.md'

function readJsonc(file) {
  const errors = []
  const value = parse(fs.readFileSync(file, 'utf8'), errors, {
    allowTrailingComma: true,
    disallowComments: false,
  })

  assert.equal(errors.length, 0, `${file} should stay valid JSONC`)
  return value
}

function run(home, ...args) {
  return execFileSync(process.execPath, [INSTALLER, '--home', home, ...args], {
    encoding: 'utf8',
  })
}

function testInstallAndUninstall() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-rules-home-'))
  const configDir = path.join(home, '.config/opencode')
  const configFile = path.join(configDir, 'opencode.jsonc')
  const claudeLink = path.join(home, '.claude/rules/agent-tools')
  const codexDir = path.join(home, '.codex')
  const codexFile = path.join(codexDir, 'AGENTS.md')
  const rtkLine = '@~/.codex/RTK.md\n'

  fs.mkdirSync(configDir, { recursive: true })
  fs.mkdirSync(codexDir, { recursive: true })
  fs.writeFileSync(
    configFile,
    `{
  // Keep this comment.
  "instructions": ["~/existing.md"],
  "theme": "test"
}
`,
  )
  fs.writeFileSync(codexFile, rtkLine)

  try {
    run(home)

    assert.equal(fs.readlinkSync(claudeLink), RULES_DIR)
    assert.ok(fs.statSync(claudeLink).isDirectory())

    let config = readJsonc(configFile)
    assert.deepEqual(config.instructions, ['~/existing.md', INSTRUCTION])
    assert.match(fs.readFileSync(configFile, 'utf8'), /Keep this comment/)

    let codex = fs.readFileSync(codexFile, 'utf8')
    assert.ok(codex.startsWith(rtkLine))
    assert.match(codex, /<!-- agent-tools rules start -->/)
    assert.match(codex, /<!-- source: rules\/general-coding\.md -->/)
    assert.ok(codex.trimEnd().endsWith('<!-- agent-tools rules end -->'))

    // Re-running must not duplicate the entry.
    run(home)

    config = readJsonc(configFile)
    assert.deepEqual(config.instructions, ['~/existing.md', INSTRUCTION])
    assert.equal(fs.readFileSync(codexFile, 'utf8'), codex)

    run(home, '--uninstall')

    assert.ok(!fs.existsSync(claudeLink))
    config = readJsonc(configFile)
    assert.deepEqual(config.instructions, ['~/existing.md'])
    assert.match(fs.readFileSync(configFile, 'utf8'), /Keep this comment/)
    assert.equal(fs.readFileSync(codexFile, 'utf8'), rtkLine)
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
}

function testDryRunCreatesNothing() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-rules-dry-'))
  const configFile = path.join(home, '.config/opencode/opencode.jsonc')
  const claudeLink = path.join(home, '.claude/rules/agent-tools')
  const codexFile = path.join(home, '.codex/AGENTS.md')

  try {
    const output = run(home, '--dry-run')

    assert.match(output, /would link/)
    assert.match(output, /would update/)
    assert.match(output, /would update Codex rules/)
    assert.ok(!fs.existsSync(claudeLink))
    assert.ok(!fs.existsSync(configFile))
    assert.ok(!fs.existsSync(codexFile))
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
}

testInstallAndUninstall()
testDryRunCreatesNothing()
console.log('agent-rules: all tests passed')
