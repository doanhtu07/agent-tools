---
name: chrome-debugging
description: 'Open a separate debug Chrome with remote debugging on port 9222, drive it over the Chrome DevTools Protocol (CDP) with Playwright/Puppeteer, keep your normal Chrome untouched, and restore its tabs with the same profile. Use when the user asks for debug Chrome, port 9222, remote debugging, CDP, a Chrome debug profile, or reactivating the debug browser session.'
---

# chrome-debugging

**9222** is the community-standard port for Chrome remote debugging (CDP). Opening a
debug Chrome safely means: a **separate profile directory**, a launch that does not
hijack the user's normal Chrome, and **killing by port** when done.

## Launching a debug Chrome

Use its own `--user-data-dir`. A non-default profile dir is **required on Chrome
136+**: Chrome silently ignores `--remote-debugging-port` on the default profile.

Started by an agent in the background (does not activate the Chrome window):

```bash
open -g -na "Google Chrome" --args \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.chrome-debug-profile" \
  --no-first-run --no-default-browser-check \
  --restore-last-session \
  --disable-backgrounding-occluded-windows \
  --disable-renderer-backgrounding \
  --disable-background-timer-throttling
```

Or run the binary directly when you want it in a rex tab or visible immediately:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.chrome-debug-profile" \
  --no-first-run --no-default-browser-check \
  --disable-backgrounding-occluded-windows \
  --disable-renderer-backgrounding \
  --disable-background-timer-throttling \
  about:blank &
```

- `open -g` does not bring the app to the foreground; `-n` launches a separate
  instance instead of routing to an existing Chrome. This is the macOS way to start
  a background debug Chrome without stealing focus at launch.
- The three `--disable-*` flags keep background/occluded tabs rendering and running
  timers so screenshots, canvas, and animations still work while Chrome sits behind
  other apps.
- macOS app bundle path is shown; on Linux use `google-chrome`/`chromium` and on
  Windows `chrome.exe`.
- In a rex session, if the user wants to see it, prefer opening it in a new tab:
  `rex window new "Debug Chrome 9222" -- /Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome ...`
- The user's normal Chrome stays untouched. Launch it first if both are starting
  fresh. Never pass a `--user-data-dir` when starting their normal browser.

## Why not plain `open -a "Google Chrome"`?

macOS LaunchServices routes `open -a` (without `-n`) to an already-running
`com.google.Chrome` process, even if that instance is the debug one. A lingering
debug Chrome therefore hijacks the user's normal Chrome launches (they see the empty
debug profile instead of their bookmarks/logins). Use the direct binary or
`open -g -na ... --args` (new instance) so the debug instance is a separate process,
and **kill it when finished**. If normal Chrome appears broken, check for a leftover
debug instance before anything else.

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

## Keeping Chrome in the background (no focus stealing)

Connecting over CDP does not focus Chrome by itself. These commands raise and focus
the window:

- `Target.createTarget` opens a foreground tab by default and raises the window. Pass
  `background: true` to open the tab in the background, or `focus: false` on recent
  Chrome to open a foreground tab without raising the window.
- `Target.activateTarget` (tab switching) raises and focuses the window.
- `Page.bringToFront`, which Playwright and Puppeteer send from some helpers.

To stay in the background:

- Launch with `open -g -na ... --args` and the three `--disable-*` flags above.
- Reuse existing tabs via `connectOverCDP` where possible. `newPage()` and
  `newContext()` create a foreground target; if you must create tabs, send
  `Target.createTarget` yourself with `background: true` (or `focus: false`).
- Avoid `Target.activateTarget`, `Page.bringToFront`, and `page.bringToFront()`.
- Keep at least one real loaded tab in the window. `background: true` cannot stop the
  window from being raised when the new tab is the window's first/only tab.
- Keep DevTools panels closed in the debug Chrome. Open DevTools windows are a known
  cause of Chrome grabbing focus on CDP calls even when no bring-to-front was sent.
- If a client cannot pass those options (Playwright, MCP servers), put a CDP relay in
  front that injects `background: true` and swallows the bring-to-front calls, for
  example `npx chrome-no-focus-relay --upstream 127.0.0.1:9222` (use
  `--focus-emulation all` only for a browser dedicated to agents), then point the
  client at the relay port. The relay cannot stop OS-level activation from AppleScript
  or `open -a`, only CDP commands.
- A background tab does not get focus or animation frames. If the page must accept
  input or run animations while backgrounded, send
  `Emulation.setFocusEmulationEnabled({ enabled: true })` on the page session. Pages
  then believe they are focused, so do not use this on a Chrome the user also browses.

If the user wants to watch or manually interact with the window, do not use the
background launch or the relay; only use them when background operation is requested.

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
  instead. For a background relaunch that also restores tabs, use the `open -g -na`
  command in [Launching a debug Chrome](#launching-a-debug-chrome), which already
  includes `--restore-last-session`.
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
