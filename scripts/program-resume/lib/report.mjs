import crypto from 'node:crypto'
import path from 'node:path'

// Program Resume Protocol (OSC 7577). The terminal supplies OSC7577_TOKEN to
// the program it starts; a report proves it knows the token with a SHA-256
// hash. Rex and herdr both implement the receiving end.
//
//   ESC ] 7577 ; pid=<pid>:time=<unix>:argv=<b64>,…[:cwd=<b64>]:mac=<hex> ESC \

export function encodeArgument(value) {
  return Buffer.from(String(value), 'utf8').toString('base64')
}

export function buildBody({ pid, time, argv, cwd, clear = false }) {
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error('pid must be a positive integer')
  }

  if (!Number.isInteger(time) || time <= 0) {
    throw new Error('time must be a positive integer')
  }

  if (clear) return `pid=${pid}:time=${time}:clear=1`

  if (!Array.isArray(argv) || argv.length === 0) {
    throw new Error('argv must contain at least one argument')
  }

  const fields = [
    `pid=${pid}`,
    `time=${time}`,
    `argv=${argv.map(encodeArgument).join(',')}`,
  ]

  if (cwd) {
    if (!path.isAbsolute(cwd)) throw new Error('cwd must be an absolute path')
    fields.push(`cwd=${encodeArgument(cwd)}`)
  }

  return fields.join(':')
}

export function signBody(body, token) {
  return crypto.createHash('sha256').update(`${body}:${token}`).digest('hex')
}

export function buildSequence(fields, token) {
  const body = buildBody(fields)
  return `\x1b]7577;${body}:mac=${signBody(body, token)}\x1b\\`
}
