# General coding practices

## Readability first

- Write code for the next person reading it, not just for the compiler.
- Prefer clear names and obvious control flow over clever compact code.
- Keep functions and components focused on one job.
- Match the surrounding style before introducing a new pattern.

## Group related code

- Put a blank line before and after a large block, such as a multi-line
  conditional, loop, `try`/`catch`, or sequence of setup steps.
- Use blank lines to separate logical steps inside a function: setup, work,
  cleanup, return.
- Do not leave unrelated statements stuck together. If two lines are not part
  of the same thought, separate them with a blank line.
- Conversely, keep tightly related one-liners together; do not scatter them.

## No em dashes

- Never use em dashes (Unicode U+2014) in any text or content: code, comments, documentation, UI copy, captions, descriptions, commit messages, or agent responses.
- Use a comma, colon, parentheses, a period, or a regular hyphen instead.

## Larger files

- Use `// MARK: <name>` comments to group related top-level functions, types,
  helpers, and sections in a larger file.
- Keep groups in a predictable order, and put a blank line between them.
- Keep code files under roughly 400 lines. Avoid 450-500+ line files unless it
  is truly necessary (for example a JSON data file or generated artifact that
  cannot be split). If a file can be split into smaller modules, do it: extract
  cohesive sections into sibling files with clear names, keep public exports
  stable, and leave the original file as the thin entry point. Smaller files
  make the architecture and its components easier to see.

```ts
// MARK: Types
type Options = { ... }

// MARK: Helpers
function normalizeName(...) { ... }

// MARK: Public API
export function createProfile(...) { ... }
```
