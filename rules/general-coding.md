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

## Larger files

- Use `// MARK: <name>` comments to group related top-level functions, types,
  helpers, and sections in a larger file.
- Keep groups in a predictable order, and put a blank line between them.

```ts
// MARK: Types
type Options = { ... }

// MARK: Helpers
function normalizeName(...) { ... }

// MARK: Public API
export function createProfile(...) { ... }
```
