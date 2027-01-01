#!/usr/bin/env node
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { parse } from 'jsonc-parser'

import { buildSequence, signBody } from './lib/report.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const INSTALLER = path.join(HERE, 'install.mjs')
const CLAUDE_HOOK = path.join(HERE, 'claude/session-start.sh')
const CODEX_HOOK = path.join(HERE, 'codex/session-start.sh')
const OPENCODE_PLUGIN = path.join(HERE, 'opencode/tui.js')
const OPENCODE_PLUGIN_DIR = path.join(HERE, 'opencode')
const TOKEN = 'dummy-token-replace-me'

function mac(body) {
  return crypto.createHash('sha256').update(`${body}:${TOKEN}`).digest('hex')
}

function readJsonc(file) {
  const errors = []
  const value = parse(fs.readFileSync(file, 'utf8'), errors, {
    allowTrailingComma: true,
    disallowComments: false,
  })

  assert.equal(errors.length, 0, `${file} should stay valid JSONC`)
  return value
}

function sequences(text) {
  const found = []
  const pattern = /\x1b\]7577;([^\x1b]*)\x1b\\/g
  let match

  while ((match = pattern.exec(text))) found.push(match[1])

  return found
}

function testSpecExample() {
  const sequence = buildSequence(
    {
      pid: 74877,
      time: 1795543200,
      argv: ['nvim', '-S', '/home/user/.local/state/nvim/sessions/8f2c1d.vim'],
    },
    TOKEN,
  )

  const [body] = sequences(sequence)

  assert.match(
    body,
    /^pid=74877:time=1795543200:argv=[^:]+:mac=9dbb99bfb856749a87563839d7ce9062818d78cf25909db93f309e0cd3b1909b$/,
  )

  const argv = body
    .match(/:argv=([^:]+):/)[1]
    .split(',')
    .map((value) => Buffer.from(value, 'base64').toString('utf8'))

  assert.deepEqual(argv, [
    'nvim',
    '-S',
    '/home/user/.local/state/nvim/sessions/8f2c1d.vim',
  ])

  assert.equal(
    signBody('pid=74877:time=1795543200:clear=1', TOKEN),
    'c30603369f98fef581a4098be889175b0c74f0641e49f8b25f4326cb38f97c93',
  )
}

function testClaudeHook() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'program-resume-claude-'))
  const tty = path.join(dir, 'tty')

  try {
    const stdin = JSON.stringify({
      session_id: '015d3962-6f9e-45c3-92bc-c7cef5068215',
      cwd: '/tmp/example project',
      hook_event_name: 'SessionStart',
    })

    execFileSync('/bin/sh', [CLAUDE_HOOK], {
      input: stdin,
      env: {
        ...process.env,
        CLAUDE_AGENT_PID: '12345',
        OSC7577_TOKEN: TOKEN,
        PROGRAM_RESUME_TTY: tty,
      },
    })

    const bodies = sequences(fs.readFileSync(tty, 'utf8'))
    assert.equal(bodies.length, 1)

    const body = bodies[0]

    assert.match(
      body,
      /^pid=12345:time=\d+:argv=[^:]+:cwd=[^:]+:mac=[0-9a-f]{64}$/,
    )

    const marker = ':mac='
    const index = body.lastIndexOf(marker)

    assert.equal(body.slice(index + marker.length), mac(body.slice(0, index)))

    const argv = body
      .match(/:argv=([^:]+):/)[1]
      .split(',')
      .map((value) => Buffer.from(value, 'base64').toString('utf8'))

    assert.deepEqual(argv, [
      'claude',
      '--resume',
      '015d3962-6f9e-45c3-92bc-c7cef5068215',
    ])

    const cwd = Buffer.from(
      body.match(/:cwd=([^:]+):mac=/)[1],
      'base64',
    ).toString('utf8')

    assert.equal(cwd, '/tmp/example project')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

function testCodexHook() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'program-resume-codex-'))
  const tty = path.join(dir, 'tty')

  try {
    const stdin = JSON.stringify({
      session_id: '019a2f7e-5b1c-7d3e-9f40-6a8b2c1d0e57',
      cwd: '/tmp/example project',
      hook_event_name: 'SessionStart',
      source: 'startup',
    })

    execFileSync('/bin/sh', [CODEX_HOOK], {
      input: stdin,
      env: {
        ...process.env,
        CODEX_AGENT_PID: '12345',
        OSC7577_TOKEN: TOKEN,
        PROGRAM_RESUME_TTY: tty,
      },
    })

    const bodies = sequences(fs.readFileSync(tty, 'utf8'))
    assert.equal(bodies.length, 1)

    const body = bodies[0]

    assert.match(
      body,
      /^pid=12345:time=\d+:argv=[^:]+:cwd=[^:]+:mac=[0-9a-f]{64}$/,
    )

    const marker = ':mac='
    const index = body.lastIndexOf(marker)

    assert.equal(body.slice(index + marker.length), mac(body.slice(0, index)))

    const argv = body
      .match(/:argv=([^:]+):/)[1]
      .split(',')
      .map((value) => Buffer.from(value, 'base64').toString('utf8'))

    assert.deepEqual(argv, [
      'codex',
      'resume',
      '019a2f7e-5b1c-7d3e-9f40-6a8b2c1d0e57',
    ])

    const cwd = Buffer.from(
      body.match(/:cwd=([^:]+):mac=/)[1],
      'base64',
    ).toString('utf8')

    assert.equal(cwd, '/tmp/example project')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function testOpenCodePlugin() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'program-resume-opencode-'))
  const tty = path.join(dir, 'tty')
  const previousToken = process.env.OSC7577_TOKEN
  const previousTty = process.env.PROGRAM_RESUME_TTY

  process.env.OSC7577_TOKEN = TOKEN
  process.env.PROGRAM_RESUME_TTY = tty

  try {
    let route = { type: 'session', sessionID: 'ses_test' }
    let listen

    const api = {
      ui: { router: { current: () => route } },
      data: {
        session: { get: () => ({ parentID: undefined }) },
        listen: (listener) => {
          listen = listener
          return () => {}
        },
      },
    }

    const module = await import(
      `${pathToFileURL(OPENCODE_PLUGIN).href}?test=${Date.now()}`
    )

    const dispose = await module.default.setup(api)

    let bodies = sequences(fs.readFileSync(tty, 'utf8'))
    assert.equal(bodies.length, 1)

    assert.match(
      bodies[0],
      /^pid=\d+:time=\d+:argv=[^:]+:cwd=[^:]+:mac=[0-9a-f]{64}$/,
    )

    const argv = bodies[0]
      .match(/:argv=([^:]+):/)[1]
      .split(',')
      .map((value) => Buffer.from(value, 'base64').toString('utf8'))

    assert.deepEqual(argv, ['opencode', '--session', 'ses_test'])

    route = { type: 'home' }
    listen()

    bodies = sequences(fs.readFileSync(tty, 'utf8'))
    assert.equal(bodies.length, 2)
    assert.match(bodies[1], /^pid=\d+:time=\d+:clear=1:mac=[0-9a-f]{64}$/)

    if (typeof dispose === 'function') await dispose()
  } finally {
    if (previousToken === undefined) delete process.env.OSC7577_TOKEN
    else process.env.OSC7577_TOKEN = previousToken
    if (previousTty === undefined) delete process.env.PROGRAM_RESUME_TTY
    else process.env.PROGRAM_RESUME_TTY = previousTty
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

function testInstaller() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'program-resume-home-'))

  try {
    const claudeFile = path.join(home, '.claude/settings.json')
    const codexFile = path.join(home, '.codex/hooks.json')
    const cliFile = path.join(home, '.config/opencode/cli.json')
    const tuiFile = path.join(home, '.config/opencode/tui.json')

    fs.mkdirSync(path.dirname(claudeFile), { recursive: true })
    fs.mkdirSync(path.dirname(codexFile), { recursive: true })
    fs.mkdirSync(path.dirname(cliFile), { recursive: true })

    fs.writeFileSync(
      codexFile,
      JSON.stringify(
        {
          hooks: {
            PreToolUse: [
              {
                matcher: 'Bash',
                hooks: [{ type: 'command', command: 'rtk hook codex' }],
              },
            ],
          },
        },
        null,
        2,
      ),
    )

    fs.writeFileSync(
      claudeFile,
      JSON.stringify(
        {
          hooks: {
            SessionStart: [
              { hooks: [{ type: 'command', command: '/bin/sh orca-hook.sh' }] },
              {
                hooks: [
                  {
                    type: 'command',
                    command: 'rex __internal session-start --agent claude',
                  },
                ],
              },
            ],
          },
        },
        null,
        2,
      ),
    )

    fs.writeFileSync(
      cliFile,
      `{
  // Keep this comment.
  "plugins": ["/tmp/existing-plugin"],
  "theme": "test"
}
`,
    )

    fs.writeFileSync(
      tuiFile,
      JSON.stringify(
        {
          plugin: [
            'file:///tmp/orca-tui.js',
            'file:///tmp/program-resume/opencode/tui.js',
          ],
        },
        null,
        2,
      ),
    )

    const run = (...args) =>
      execFileSync(process.execPath, [INSTALLER, '--home', home, ...args], {
        encoding: 'utf8',
      })

    run()

    let settings = JSON.parse(fs.readFileSync(claudeFile, 'utf8'))
    const commands = settings.hooks.SessionStart.flatMap((group) =>
      group.hooks.map((hook) => hook.command),
    )

    assert.ok(commands.some((command) => command.includes('orca-hook.sh')))
    assert.ok(
      commands.some((command) =>
        command.includes('program-resume/claude/session-start.sh'),
      ),
    )
    assert.ok(
      !commands.some((command) =>
        command.includes('rex __internal session-start'),
      ),
    )

    let cli = readJsonc(cliFile)
    assert.deepEqual(cli.plugins, ['/tmp/existing-plugin', OPENCODE_PLUGIN_DIR])
    assert.match(fs.readFileSync(cliFile, 'utf8'), /Keep this comment/)

    let tui = readJsonc(tuiFile)
    assert.deepEqual(tui.plugin, ['file:///tmp/orca-tui.js'])

    let codex = JSON.parse(fs.readFileSync(codexFile, 'utf8'))
    assert.equal(codex.hooks.PreToolUse[0].hooks[0].command, 'rtk hook codex')
    const codexCommands = codex.hooks.SessionStart.flatMap((group) =>
      group.hooks.map((hook) => hook.command),
    )
    assert.ok(
      codexCommands.some((command) =>
        command.includes('program-resume/codex/session-start.sh'),
      ),
    )

    // Re-running must not duplicate the entry.
    run()

    cli = readJsonc(cliFile)
    assert.deepEqual(cli.plugins, ['/tmp/existing-plugin', OPENCODE_PLUGIN_DIR])

    settings = JSON.parse(fs.readFileSync(claudeFile, 'utf8'))
    const ourHooks = settings.hooks.SessionStart.flatMap(
      (group) => group.hooks,
    ).filter((hook) =>
      hook.command.includes('program-resume/claude/session-start.sh'),
    )

    assert.equal(ourHooks.length, 1)

    codex = JSON.parse(fs.readFileSync(codexFile, 'utf8'))
    const ourCodexHooks = codex.hooks.SessionStart.flatMap(
      (group) => group.hooks,
    ).filter((hook) =>
      hook.command.includes('program-resume/codex/session-start.sh'),
    )
    assert.equal(ourCodexHooks.length, 1)
    assert.equal(codex.hooks.PreToolUse.length, 1)

    // Uninstall must leave unrelated entries alone.
    run('--uninstall')

    settings = JSON.parse(fs.readFileSync(claudeFile, 'utf8'))
    const afterUninstall = settings.hooks.SessionStart.flatMap((group) =>
      group.hooks.map((hook) => hook.command),
    )

    assert.ok(
      afterUninstall.some((command) => command.includes('orca-hook.sh')),
    )
    assert.ok(
      !afterUninstall.some((command) => command.includes('program-resume')),
    )

    cli = readJsonc(cliFile)
    assert.deepEqual(cli.plugins, ['/tmp/existing-plugin'])

    tui = readJsonc(tuiFile)
    assert.deepEqual(tui.plugin, ['file:///tmp/orca-tui.js'])

    codex = JSON.parse(fs.readFileSync(codexFile, 'utf8'))
    assert.equal(codex.hooks.SessionStart, undefined)
    assert.equal(codex.hooks.PreToolUse.length, 1)
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
}

function testDryRunCreatesNothing() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'program-resume-dry-'))
  const claudeFile = path.join(home, '.claude/settings.json')
  const codexFile = path.join(home, '.codex/hooks.json')
  const cliFile = path.join(home, '.config/opencode/cli.json')

  try {
    const output = execFileSync(
      process.execPath,
      [INSTALLER, '--home', home, '--dry-run'],
      { encoding: 'utf8' },
    )

    assert.match(output, /would update/)
    assert.ok(!fs.existsSync(claudeFile))
    assert.ok(!fs.existsSync(codexFile))
    assert.ok(!fs.existsSync(cliFile))
  } finally {
    fs.rmSync(home, { recursive: true, force: true })
  }
}

testSpecExample()
testClaudeHook()
testCodexHook()
testInstaller()
testDryRunCreatesNothing()
await testOpenCodePlugin()
console.log('program-resume: all tests passed')
