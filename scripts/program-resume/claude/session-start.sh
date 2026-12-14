#!/bin/sh
# Claude Code SessionStart hook: tell the terminal how to resume this session.
#
# Registered by scripts/program-resume/install.mjs as:
#   CLAUDE_AGENT_PID="$PPID" /bin/sh …/session-start.sh
#
# Claude does not implement OSC 7577 itself, so this hook reports on its
# behalf. The terminal must support the protocol (Rex and herdr do) and set
# OSC7577_TOKEN for the Claude process; otherwise this is a no-op.

session_id=""
cwd=""
json=$(cat 2>/dev/null || true)

# Parse the hook payload. jq is preferred; the sed fallback keeps the hook
# dependency-free on machines without it.
if [ -n "$json" ]; then
    if command -v jq >/dev/null 2>&1; then
        session_id=$(printf '%s' "$json" | jq -r '.session_id // empty' 2>/dev/null || true)
        cwd=$(printf '%s' "$json" | jq -r '.cwd // empty' 2>/dev/null || true)
    else
        session_id=$(printf '%s' "$json" | sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
        cwd=$(printf '%s' "$json" | sed -n 's/.*"cwd"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)
    fi
fi

[ -n "$session_id" ] || exit 0

token=${OSC7577_TOKEN:-}
[ -n "$token" ] || exit 0

# The hook can run inside a detached helper, so PPID is only a hint. Walk up
# to the Claude process and report for that pid.
find_claude_pid() {
    candidate=$1
    hops=0

    while [ -n "$candidate" ] && [ "$candidate" -gt 1 ] 2>/dev/null && [ "$hops" -lt 12 ]; do
        command=$(ps -o command= -p "$candidate" 2>/dev/null || true)

        case "$command" in
            claude | claude\ * | */claude | */claude\ *) printf '%s\n' "$candidate"; return 0 ;;
        esac

        candidate=$(ps -o ppid= -p "$candidate" 2>/dev/null | tr -d ' ')
        hops=$((hops + 1))
    done

    return 1
}

pid=${CLAUDE_AGENT_PID:-$PPID}
case "$pid" in
    '' | *[!0-9]*) pid="" ;;
esac

if [ -n "$pid" ]; then
    found=$(find_claude_pid "$pid" || true)
    [ -n "$found" ] && pid=$found
fi

[ -n "$pid" ] || exit 0

case "$cwd" in
    /*) ;;
    *) cwd=$PWD ;;
esac

# Encode and sign one report.
b64() {
    printf '%s' "$1" | base64 | tr -d '\n'
}

if command -v shasum >/dev/null 2>&1; then
    hash_cmd="shasum -a 256"
elif command -v sha256sum >/dev/null 2>&1; then
    hash_cmd="sha256sum"
else
    exit 0
fi

time=$(date +%s)
argv=$(b64 "claude"),$(b64 "--resume"),$(b64 "$session_id")
body="pid=$pid:time=$time:argv=$argv:cwd=$(b64 "$cwd")"
mac=$(printf '%s:%s' "$body" "$token" | $hash_cmd | cut -c1-64)
[ -n "$mac" ] || exit 0

# Hook stdout is captured by Claude, and a detached hook may not have /dev/tty.
# Write to the Claude process's controlling terminal instead.
tty=${PROGRAM_RESUME_TTY:-}
if [ -z "$tty" ]; then
    tty_name=$(ps -o tty= -p "$pid" 2>/dev/null | tr -d ' ')

    case "$tty_name" in
        '' | '?' | '??') ;;
        *) tty="/dev/$tty_name" ;;
    esac
fi

if [ -z "$tty" ]; then
    tty=/dev/tty
fi

# PROGRAM_RESUME_TTY is a test hook and may not exist yet; the write creates it.
if [ -z "${PROGRAM_RESUME_TTY:-}" ] && [ ! -w "$tty" ]; then
    exit 0
fi

esc=$(printf '\033')
printf '%s]7577;%s:mac=%s%s\\' "$esc" "$body" "$mac" "$esc" >"$tty" 2>/dev/null || exit 0
