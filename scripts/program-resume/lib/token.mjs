import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

// The protocol requires 22–64 characters of [A-Za-z0-9_-].
const TOKEN = /^[A-Za-z0-9_-]{22,64}$/

export function validToken(value) {
  return typeof value === 'string' && TOKEN.test(value) ? value : undefined
}

// OpenCode 2.5.x removes OSC7577_TOKEN from process.env before plugins load.
// The variable is still visible in the process's initial environment, so read
// the startup snapshot instead of trusting process.env alone.
export function readStartupToken(pid = process.pid) {
  const current = validToken(process.env.OSC7577_TOKEN)
  if (current) return current

  if (process.platform === 'linux') {
    try {
      const raw = fs.readFileSync(`/proc/${pid}/environ`)

      for (const entry of raw.toString('utf8').split('\0')) {
        if (entry.startsWith('OSC7577_TOKEN=')) {
          return validToken(entry.slice('OSC7577_TOKEN='.length))
        }
      }
    } catch {}
  }

  if (process.platform === 'darwin') {
    try {
      // `ps eww` appends the process's initial environment to its command.
      const out = execFileSync(
        'ps',
        ['eww', '-p', String(pid), '-o', 'command='],
        { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
      )

      const match = out.match(
        /(?:^|\s)OSC7577_TOKEN=([A-Za-z0-9_-]{22,64})(?=\s|$)/,
      )

      return match ? match[1] : undefined
    } catch {}
  }

  return undefined
}
