# React Native Component Structure

Follow this structure when writing React Native components.

## Template

```tsx
import React from 'react'
import { View, Text, StyleSheet } from 'react-native'

const MyComponent = ({ prop1, prop2 }) => {
  // MARK: Variables + States
  // Declare constants, hooks, and state variables here

  // State declarations
  const [count, setCount] = useState(0)

  // MARK: Effects

  // useEffect, useLayoutEffect, etc.

  // MARK: Preparation

  // Styles, style variables, UI flags/variables
  const styles = StyleSheet.create({
    container: {
      flex: 1,
    },
  })

  // MARK: Renderers

  return <View style={styles.container}>{/* Component JSX */}</View>
}

export default MyComponent
```

## Rules

1. **Variables + States** - Declare constants, hooks, and state at the top of the component function body
2. **Effects** - Group all useEffect, useLayoutEffect, and other side effects under `// MARK: Effects`
3. **Preparation** - Define styles (StyleSheet.create), derived data, and any style-related variables under `// MARK: Preparation`
4. **Renderers** - Return JSX (or `null`) under `// MARK: Renderers`

## `components/` vs `features/`

- `components/` holds **generic, presentational** building blocks. They may use
  app-wide providers (theme, store) but must not import a feature's
  providers/hooks, so they stay reusable outside that feature.
- `features/<feature>/` holds **feature-bound** components. They may read that
  feature's providers/hooks directly instead of receiving the same values as
  props.
- **Prop-plumbing signal:** a component belongs in its feature when its parent
  destructures one or more `use*()` hooks only to feed its props, or when most
  of its props are values that already exist in a provider the component could
  call itself. Move the component (and its internal children) into the feature
  and let it read those hooks directly.
- High prop count alone is **not** the signal. Presentation knobs (`variant`,
  `size`, `testID`, `onPress`, render slots) are legitimate props for a generic
  component; keep those in `components/`.
- When a component must stay generic but only one feature uses it, add a thin
  feature container that reads the hooks and passes plain data down to the
  generic component.

## Shared values (strict setters)

Shared values that cross a component, hook, or provider boundary are owned by
whoever calls `useSharedValue`. The owner is the **only** place that may
mutate the raw value; consumers get a read-only handle plus owner actions.

- **Read-only handles:** type passed shared values as `ReadSharedValue<T>`
  (for example `@/types/shared-value`) in props, hook params, and context. It
  allows `.value` reads but makes `.set()`, `.modify()`, and `.value =`
  compile errors.
- **Owner actions:** the owner exposes named action callbacks (for example
  `setCameraPose`, `fillCell`, `replaceFilled`, `clearTarget`, `selectTarget`,
  `requestCenter`, `startExit`). Consumers call those actions instead of
  writing the shared value.
- **Worklets:** actions invoked from gestures or `useAnimatedReaction` must be
  worklets (`'worklet'` directive inside `useCallback`) and may only touch
  shared values owned by the same owner. Give actions meaningful names, not
  raw per-value setters like `setScale`.
- **`useAnimatedReaction`:** never pass the third `dependencies` argument. It
  only applies to Reanimated on the web without the Babel plugin and is ignored
  on native (Reanimated logs a dev warning). Worklet closures are tracked
  automatically; keep captured values in shared values or stable callbacks.
- **Local values:** a shared value that never leaves its component/hook may be
  mutated directly inside the owner. If it is passed to a child, pass it as
  `ReadSharedValue<T>` so only the owner writes.
- **Traceability:** a grep for `.set(`, `.modify(`, or `.value =` on a shared
  value should only match its owner file.
