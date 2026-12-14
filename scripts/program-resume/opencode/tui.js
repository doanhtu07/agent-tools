import fs from 'node:fs'

import { buildSequence } from '../lib/report.mjs'
import { closeReportSink, openReportSink } from '../lib/sink.mjs'
import { readStartupToken } from '../lib/token.mjs'

// OpenCode does not report a resume command yet. This TUI plugin reports the
// session on screen as `opencode --session <id>` so a terminal that implements
// OSC 7577 (Rex and herdr) reopens the same conversation after a restart.
//
// The plugin runs in the TUI process, which owns the pty. It never reports from
// the background service, which has no terminal to write to.

const TICK_MS = 500
const MAX_ANCESTRY = 32

function routeSessionID(api) {
  let route
  try {
    route = api?.ui?.router?.current?.()
  } catch {
    return undefined
  }

  if (!route) return undefined

  if (route.type === 'session' && typeof route.sessionID === 'string') {
    return route.sessionID
  }

  if (route.name === 'session' && typeof route.params?.sessionID === 'string') {
    return route.params.sessionID
  }

  return undefined
}

function sessionRecord(api, id) {
  try {
    return api?.data?.session?.get?.(id)
  } catch {
    return undefined
  }
}

function rootSessionID(api, id) {
  const seen = new Set()
  let current = id

  while (current && !seen.has(current) && seen.size < MAX_ANCESTRY) {
    seen.add(current)

    const record = sessionRecord(api, current)
    const parent = record?.parentID ?? record?.data?.parentID

    if (!parent) return current

    current = parent
  }

  return id
}

function write(fd, text) {
  try {
    return fs.writeSync(fd, text)
  } catch {
    return 0
  }
}

function start(api) {
  if (typeof api?.ui?.router?.current !== 'function') return undefined

  const token = readStartupToken()
  if (!token) return undefined

  // Children and tools must not be able to report in this TUI's place.
  delete process.env.OSC7577_TOKEN

  const fd = openReportSink()
  const cwd = process.cwd()
  let reported = undefined
  let disposed = false

  const send = () => {
    if (disposed) return

    const sessionID = rootSessionID(api, routeSessionID(api))

    if (!sessionID) {
      if (reported) {
        write(
          fd,
          buildSequence(
            {
              pid: process.pid,
              time: Math.floor(Date.now() / 1000),
              clear: true,
            },
            token,
          ),
        )
        reported = null
      }

      return
    }

    if (sessionID === reported) return

    write(
      fd,
      buildSequence(
        {
          pid: process.pid,
          time: Math.floor(Date.now() / 1000),
          argv: ['opencode', '--session', sessionID],
          cwd,
        },
        token,
      ),
    )

    reported = sessionID
  }

  const timer = setInterval(send, TICK_MS)
  if (timer.unref) timer.unref()

  let unsubscribe = () => {}
  try {
    const result = api?.data?.listen?.(() => send())
    if (typeof result === 'function') unsubscribe = result
  } catch {}

  const dispose = () => {
    disposed = true
    clearInterval(timer)

    try {
      unsubscribe()
    } catch {}

    closeReportSink(fd)

    if (globalThis.__programResumeDispose === dispose) {
      delete globalThis.__programResumeDispose
    }
  }

  // A hot reload starts a new generation; retire the previous one first.
  try {
    globalThis.__programResumeDispose?.()
  } catch {}
  globalThis.__programResumeDispose = dispose

  send()
  return dispose
}

// OpenCode 2's TUI context.
async function setup(api) {
  const dispose = start(api)
  if (!dispose) return

  try {
    api?.lifecycle?.onDispose?.(dispose)
  } catch {}

  return dispose
}

// OpenCode 1's TUI plugin API. Kept as a no-op for 2.x, where setup() runs.
async function legacyTui(api) {
  if (!/^1\./.test(String(api?.app?.version || ''))) return

  // v1 exposes route.current instead of ui.router.current().
  const v1 = {
    ui: { router: { current: () => api.route?.current } },
    data: {
      session: { get: (id) => api.state?.session?.get?.(id) },
      listen: (listener) => api.event?.on?.('*', listener) ?? (() => {}),
    },
    lifecycle: api.lifecycle,
  }

  const dispose = start(v1)
  if (!dispose) return

  try {
    api?.lifecycle?.onDispose?.(dispose)
  } catch {}
}

export default { id: 'program-resume', setup, tui: legacyTui }
