---
name: keeping-you-awake
description: 'Prevent a Mac from sleeping by driving the KeepingYouAwake menu bar app through its keepingyouawake:// URL scheme. Use when the user asks to keep the Mac awake or stop it sleeping during a long job, wants sleep prevention turned off, or asks whether sleep is currently being prevented.'
---

# keeping-you-awake

KeepingYouAwake is a menu bar wrapper around macOS `caffeinate`. It has no CLI and
no AppleScript dictionary; everything goes through its URL scheme.

## Check that it is installed first

```sh
test -d /Applications/KeepingYouAwake.app && echo installed
```

If it is missing, stop. Tell the user KeepingYouAwake is not installed. Do not
substitute `caffeinate`, `pmset`, `Caffeine.app`, or anything else unless the user
explicitly asks for a different tool.

## Activate, deactivate, toggle

```sh
open -g "keepingyouawake:///activate?minutes=90"   # fixed duration
open -g "keepingyouawake:///activate"              # indefinite
open -g "keepingyouawake:///deactivate"
open -g "keepingyouawake:///toggle"
```

Use one unit only: `seconds=`, `minutes=`, or `hours=`. Unknown parameters are
silently ignored, so `?duration=90` behaves like a bare activate. Prefer an
explicit duration. On 1.6.x a bare `activate` blocks sleep until deactivated; it
does not fall back to the configured default duration.

Activation also prevents the **display** from sleeping (`caffeinate -di`), so the
screen stays on. Say so when activating for a long job.

## Check the current state

```sh
kya=$(pgrep -f "KeepingYouAwake.app/Contents/MacOS/KeepingYouAwake" | head -1)
pgrep -lf "caffeinate .*-w $kya"
```

- no `kya` pid, or no matching caffeinate line → inactive
- `caffeinate -di -t 300 -w <pid>` → active for 300 seconds total
- `caffeinate -di -w <pid>` → active indefinitely

Remaining time comes from the power assertions, which report the live timeout:

```sh
pmset -g assertions | grep -A3 "Created for PID: $kya"
```

Report state as a sentence, e.g. "Active for another 42 minutes, display sleep is
also blocked" or "Inactive".

## Clean up

Deactivate anything you activated once the work is done, unless the user asked to
leave it on. Never leave an indefinite activation behind without saying so.

## Preferences (read-only)

```sh
defaults read info.marcel-dierkes.KeepingYouAwake
```

Relevant keys: `Durations`, `AllowDisplaySleep`, `ActivateOnLaunch`,
`DeactivateOnUserSwitchEnabled`, `LaunchAtLogin`, `BatteryCapacityThreshold*`,
`LowPowerModeMonitoringEnabled`, `IsQuitOnTimerExpirationEnabled`.
Do not `defaults write` these unless the user asks; the running app caches them and
it silently changes their setup.

## Limits

- Closing the lid still sleeps a laptop. Nothing here changes that.
- On battery, a configured capacity threshold can deactivate it without warning.
- `open` launches the app if needed, so the first activate may pop it into the menu bar.
- A timer expiring ends activation silently; the app may also quit if that preference is on.
- Do not use AppleScript/System Events menu bar clicking. The URL scheme covers every action.
