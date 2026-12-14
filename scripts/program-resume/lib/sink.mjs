import fs from 'node:fs'

// A TUI's stdout is the pty, but other renderers may paint over a raw write.
// Prefer the controlling terminal; fall back to stdout when there is no tty.
export function openReportSink() {
  if (process.env.PROGRAM_RESUME_TTY) {
    return fs.openSync(process.env.PROGRAM_RESUME_TTY, 'a')
  }

  try {
    return fs.openSync('/dev/tty', 'w')
  } catch {
    return 1
  }
}

export function closeReportSink(fd) {
  if (fd > 2) {
    try {
      fs.closeSync(fd)
    } catch {}
  }
}
