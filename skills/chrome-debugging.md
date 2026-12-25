---
name: chrome-debugging
description: 'Open a separate debug Chrome with remote debugging on port 9222, drive it over the Chrome DevTools Protocol (CDP) with Playwright/Puppeteer, keep your normal Chrome untouched, and restore its tabs with the same profile. Use when the user asks for debug Chrome, port 9222, remote debugging, CDP, a Chrome debug profile, or reactivating the debug browser session.'
---

# chrome-debugging

**9222** is the community-standard port for Chrome remote debugging (CDP). Opening a
debug Chrome safely means: a **separate profile directory**, a **direct binary
launch** (not `open -a`), and **killing by port** when done.

## Launching a debug Chrome

Run the binary directly with its own `--user-data-dir`. A non-default profile dir is
**required on Chrome 136+** — Chrome silently ignores `--remote-debugging-port` on the
default profile.

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.chrome-debug-profile" \
  --no-first-run --no-default-browser-check \
  about:blank &
```

- macOS app bundle path is shown; on Linux use `google-chrome`/`chromium` and on
  Windows `chrome.exe`.
- In a rex session, prefer opening it in a new tab so the user can see it:
  `rex window new "Debug Chrome 9222" -- /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome ...`
- The user's normal Chrome stays untouched — launch it first if both are starting
  fresh. Never pass a `--user-data-dir` when starting their normal browser.

## Why not `open -a "Google Chrome"`?

macOS LaunchServices routes `open -a` to an already-running `com.google.Chrome`
process, even if that instance is the debug one. A lingering debug Chrome therefore
hijacks the user's normal Chrome launches (they see the empty debug profile instead
of their bookmarks/logins). Launch the binary directly so the debug instance is a
separate process, and **kill it when finished**. If normal Chrome appears broken,
check for a leftover debug instance before anything else.

## Verify and connect

```bash
curl -s http://127.0.0.1:9222/json/version    # Browser + webSocketDebuggerUrl
curl -s http://127.0.0.1:9222/json/list       # open tabs
```

- Playwright: `chromium.connectOverCDP('http://127.0.0.1:9222')`
- Puppeteer: `puppeteer.connect({ browserURL: 'http://127.0.0.1:9222' })`
- Raw CDP: connect to the `webSocketDebuggerUrl`.

The debug port binds to `127.0.0.1` only. Never add
`--remote-debugging-address=0.0.0.0` unless the user explicitly accepts that anyone
who can reach the port controls the browser (cookies, pages, navigation).

## Restoring tabs on the next debug launch

Tabs are saved in `<profile>/Default/Sessions/`, but Chrome only reopens them when
asked. Reuse the **same** `--user-data-dir` and add `--restore-last-session`:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.chrome-debug-profile" \
  --no-first-run --no-default-browser-check \
  --restore-last-session &
```

- **Omit `about:blank`** (or any startup URL) when restoring, or it opens that
  instead.
- Without the flag, a plain relaunch shows the **New Tab Page**: the profile's
  `session.restore_on_startup` is unset, which defaults to 5. For automatic restore,
  set `"session": {"restore_on_startup": 1}` in `<profile>/Default/Preferences`
  while that Chrome is closed (the "Continue where you left off" setting).
- Closing with Cmd+Q on the debug window (or `kill <pid>`) exits cleanly and makes
  the saved session reliable. `profile.exit_type: "Crashed"` while Chrome is running
  is normal.

## Clean shutdown

Kill **only** the debug instance by its listening port:

```bash
kill $(lsof -ti tcp:9222 -sTCP:LISTEN)
lsof -nP -iTCP:9222 -sTCP:LISTEN   # should now print nothing
```

Closing the rex tab does not always end Chrome (the process can survive its pane),
so verify with `lsof` and kill the PID if it is still listening. The user's normal
Chrome has no 9222 listener and is unaffected.

## Gotchas

- One Chrome instance per `--user-data-dir`; reusing a profile dir that is already
  open just focuses the existing instance.
- Grep running Chrome processes for `--user-data-dir` to tell debug from normal:
  `ps -axo pid,command | grep -- '--user-data-dir'`.
- If the page behaves oddly after edits, check which profile the process is using
  before assuming the user's real profile is involved.
