# `::ng-deep` Usage

## Rule

**Use `::ng-deep` only for styling `[innerHTML]` content. Do not use it for regular template elements.**

## Why It Exists

Angular's emulated view encapsulation adds `_ngcontent-xxx` scoping attributes to CSS selectors. Elements injected via `[innerHTML]` never receive these attributes, so plain CSS selectors silently fail to match them.

`::ng-deep` tells Angular to ignore scoping for a selector and its descendants — the only way to style `[innerHTML]` content from component CSS.

## When to Use

| Scenario                  | Use `::ng-deep`? | Reason                           |
| ------------------------- | ---------------- | -------------------------------- |
| `[innerHTML]` content     | ✅ Yes           | Elements lack scoping attributes |
| Regular template elements | ❌ No            | Scoping works normally           |
| Global utility classes    | ❌ No            | Use global stylesheet instead    |

## Examples

```css
/* ✅ Correct — styling innerHTML markdown content */
:host ::ng-deep .bubble__text > :first-child {
  margin-top: 0;
}

:host ::ng-deep .bubble__text a {
  color: var(--ask-ai-color-text-link);
}

/* ❌ Wrong — regular template element, scoping works fine */
:host ::ng-deep .bubble__author {
  color: red;
}

/* ✅ Correct — same rule without ::ng-deep */
.bubble__author {
  color: red;
}
```

## Alternatives

If `::ng-deep` feels overused, consider:

1. **`ViewEncapsulation.None`** — removes all scoping for the component. Styles leak globally but are acceptable for self-contained components with namespaced classes (e.g., `.bubble__*`).

2. **CSS custom properties** — pass contextual values via inherited variables. Works across `[innerHTML]` boundaries without `::ng-deep`.

```css
/* Set on wrapper, inherited by innerHTML descendants */
.bubble__text {
  --link-color: var(--ask-ai-color-text-link);
}

.bubble--user .bubble__text {
  --link-color: var(--ask-ai-color-user-bubble-text);
}

/* Global rule reads the variable — no ::ng-deep needed */
a {
  color: var(--link-color);
}
```

## Deprecation Status

`::ng-deep` is deprecated in Angular but has **no replacement** for `[innerHTML]` styling. It will remain functional for the foreseeable future. Use it sparingly and only where alternatives don't apply.
